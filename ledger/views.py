import json
import re
from datetime import date

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import transaction, IntegrityError
from django.http import JsonResponse
from django.utils.timezone import localdate
from django.views.decorators.csrf import ensure_csrf_cookie

from .models import Member, Entry, Pool, PendingAccess


def check(condition, message="Invalid request"):
    if not condition:
        raise ValueError(message)


def field(data, name, length=80):
    value = data[name].strip()
    check(0 < len(value) <= length, f"Check {name}")
    return value


def snapshot(user, selected):
    if not user.is_authenticated:
        return {"user": None}
    pools = list(Pool.objects.filter(member__user=user, member__active=True).order_by("id").values())
    result = {"user": user.first_name, "phone": user.username, "pools": pools}
    result["access"] = list(user.pendingaccess_set.values("id", "pool_id", "pool__name", "invited", "role"))
    if not pools:
        check(not selected, "Record unavailable")
        return result
    pool = selected or pools[0]["id"]
    me = Member.objects.get(pool_id=pool, user=user, active=True)
    if me.role == "admin":
        result["review"] = list(PendingAccess.objects.filter(pool_id=pool).values(
            "id", "user__first_name", "user__username", "invited", "role"))
    members = [{"id": m.id, "name": m.user.first_name, "role": m.role, "active": m.active}
               for m in Member.objects.filter(pool_id=pool).select_related("user").order_by("id")]
    entries = list(Entry.objects.filter(pool_id=pool).exclude(status="cancelled").order_by("-date", "-id").values())
    return dict(result, pool=pool, me=me.id, members=members, entries=entries)


def record(me, data, pool, entry=None):
    kind = data["kind"]
    check(kind in ("Income", "Expense", "Loan", "Repayment", "Settlement"))
    amount = data["amount"]
    check(type(amount) is int and 0 < amount <= 10**12, "Check amount")
    ids = {str(i) for i in pool.member_set.filter(active=True).values_list("id", flat=True)}
    if entry:
        check(kind == entry.kind)
        ids.update(entry.changes)
    member = str(data.get("member"))
    loan = None
    title = field(data, "title", 100)
    if kind == "Repayment":
        loan = pool.entry_set.get(pk=data["loan"], kind="Loan", status="approved")
        member = next(iter(loan.changes))
        title = loan.title
        ids.add(member)
        payments = loan.entry_set.filter(status__in=["approved", "pending"])
        if entry:
            payments = payments.exclude(pk=entry.pk)
        reserved = sum(payments.values_list("amount", flat=True))
        check(amount + reserved <= loan.amount, "Amount exceeds outstanding loan including pending payments")
    check(member in ids)
    changes = {member: amount if kind in ("Income", "Repayment") else -amount}
    if kind == "Expense" and data.get("split"):
        shares = data["split"]
        check(isinstance(shares, dict) and shares.keys() <= ids)
        check(all(type(v) is int and v >= 0 for v in shares.values()) and sum(shares.values()) == amount,
              "Shares must add up to the expense")
        changes = {k: -v for k, v in shares.items() if v}
    if kind == "Settlement":
        other = str(data["other"])
        check(me.role == "admin" and other in ids and other != member)
        # A payment outside the pool raises the payer's net contribution.
        changes = {member: amount, other: -amount}
    note = data.get("note", "").strip()
    if kind == "Repayment" and data.get("method"):
        note = (field(data, "method", 20) + " " + note).strip()
    check(len(note) <= 250)
    if entry is None:
        entry = Entry(pool=pool, author=me, kind=kind,
                      status="approved" if me.role == "admin" else "pending")
    elif kind == "Loan":
        payments = entry.entry_set.filter(status__in=["pending", "approved"])
        check(amount >= sum(payments.values_list("amount", flat=True)),
              "Loan cannot be less than approved and pending repayments")
        check(changes.keys() == entry.changes.keys() or not payments.exists(),
              "The lending pot cannot change while repayments exist")
        payments.update(title=title)
    entry.title = title
    entry.amount = amount
    entry.changes = changes
    entry.note = note
    entry.loan = loan
    entry.date = date.fromisoformat(data["date"]) if data.get("date") else localdate()
    entry.save()


def manage_entry(me, pool, action, data):
    entry = pool.entry_set.exclude(status="cancelled").get(pk=data["id"])
    check(me.role == "admin" or (entry.author_id == me.id and entry.status == "pending"),
          "Only owners can change reviewed transactions")
    if action == "edit-entry":
        record(me, data, pool, entry)
    else:
        if entry.kind == "Loan":
            entry.entry_set.update(status="cancelled")
        entry.status = "cancelled"
        entry.save(update_fields=["status"])


def manage_pool(pool, action, data):
    if action == "settings":
        pool.name = field(data, "name")
        check(type(data["allow_requests"]) is bool)
        pool.allow_requests = data["allow_requests"]
        pool.save()
    elif action == "delete-pool":
        check(data["confirm"] == pool.name, "Type the exact pool name to confirm")
        # Remove protected repayment references before their loans and members.
        pool.entry_set.filter(loan__isnull=False).delete()
        pool.entry_set.all().delete()
        pool.delete()
    else:
        target = pool.member_set.get(pk=data["id"], active=True)
        check(target.role != "admin", "Cannot change the pool owner")
        if action == "remove":
            target.active = False
        else:
            check(data["role"] in ("member", "viewer"))
            target.role = data["role"]
        target.save()


def submit_access(pool, user, invited=False, role="member"):
    check(not pool.member_set.filter(user=user, active=True).exists(), "Already a member")
    check(not pool.pendingaccess_set.filter(user=user).exists(), "An invitation or request is already pending")
    pool.pendingaccess_set.create(user=user, invited=invited, role=role)


def change(request, action, data):
    if action == "logout":
        logout(request)
        return None
    if action in ("signup", "login", "invite", "profile"):
        phone = re.sub(r"[\s-]", "", data["phone"])
        check(re.fullmatch(r"\+?[0-9]{7,15}", phone), "Check the phone number")
    if action in ("signup", "login"):
        password = data["password"]
        if action == "signup":
            check(len(password) >= 8 and password == data["confirm"], "Use matching passwords of 8+ characters")
            user = User.objects.create_user(phone, password=password, first_name=field(data, "name"))
        else:
            user = authenticate(request, username=phone, password=password)
            check(user, "Incorrect phone number or password")
        login(request, user)
        return None
    check(request.user.is_authenticated, "Sign in again")
    if action == "profile":
        user = request.user
        if phone != user.username or data.get("password"):
            check(user.check_password(data.get("current", "")), "Check your current password")
        if data.get("password"):
            check(len(data["password"]) >= 8 and data["password"] == data["confirm"],
                  "Use matching passwords of 8+ characters")
            user.set_password(data["password"])
        user.first_name = field(data, "name")
        user.username = phone
        user.save()
        if data.get("password"):
            from django.contrib.auth import update_session_auth_hash
            update_session_auth_hash(request, user)
        return data.get("pool")
    if action == "pool":
        pool = Pool.objects.create(name=field(data, "name"))
        Member.objects.create(pool=pool, user=request.user, role="admin")
        return pool.id
    pool = Pool.objects.select_for_update().get(pk=data["pool"])
    if action == "request":
        check(pool.allow_requests, "This pool is invitation only")
        submit_access(pool, request.user)
        return None
    if action in ("accept", "decline", "cancel"):
        pending = pool.pendingaccess_set.get(pk=data["id"])
        owner = pool.member_set.filter(user=request.user, role="admin").exists()
        applicant = pending.user_id == request.user.id
        recipient = applicant if pending.invited else owner
        sender = owner if pending.invited else applicant
        check(sender if action == "cancel" else recipient, "Not authorized")
        if action == "accept":
            pool.member_set.update_or_create(user=pending.user, defaults={"active": True, "role": pending.role})
        pending.delete()
        return pool.id if owner or action == "accept" else None

    me = pool.member_set.get(user=request.user, active=True)
    check(me.role != "viewer", "View only")
    if action == "entry":
        record(me, data, pool)
    elif action in ("edit-entry", "delete-entry"):
        manage_entry(me, pool, action, data)
    else:
        check(me.role == "admin", "Admin required")
        if action in ("settings", "delete-pool", "role", "remove"):
            manage_pool(pool, action, data)
        elif action == "invite":
            user = User.objects.filter(username=phone).first()
            check(user, "Ask this person to sign up first")
            check(data["role"] in ("member", "viewer"))
            submit_access(pool, user, invited=True, role=data["role"])
        else:
            check(action in ("approved", "rejected"))
            check(pool.entry_set.filter(id=data["id"], status="pending").update(status=action),
                  "Already reviewed")
    return pool.id


@ensure_csrf_cookie
def api(request, action):
    try:
        if action == "state" and request.method == "GET":
            return JsonResponse(snapshot(request.user, int(request.GET.get("pool", 0))))
        if request.method != "POST":
            return JsonResponse({"error": "POST required"}, status=405)
        with transaction.atomic():
            selected = change(request, action, json.loads(request.body))
            return JsonResponse(snapshot(request.user, selected))
    except IntegrityError:
        message = "Account or membership already exists"
    except (Member.DoesNotExist, Pool.DoesNotExist, Entry.DoesNotExist, PendingAccess.DoesNotExist):
        message = "Record unavailable"
    except (KeyError, AttributeError, TypeError, OverflowError):
        message = "Check the supplied fields"
    except ValueError as error:
        message = str(error)
    return JsonResponse({"error": message}, status=400)
