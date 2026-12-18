from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone


class Pool(models.Model):
    allow_requests = models.BooleanField(default=True)
    name = models.CharField(max_length=80)


class Member(models.Model):
    active = models.BooleanField(default=True)
    pool = models.ForeignKey(Pool, on_delete=models.CASCADE)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    role = models.CharField(max_length=12)

    class Meta:
        unique_together = ("pool", "user")


class Entry(models.Model):
    pool = models.ForeignKey(Pool, on_delete=models.CASCADE)
    author = models.ForeignKey(Member, on_delete=models.PROTECT)
    kind = models.CharField(max_length=15)
    title = models.CharField(max_length=100)
    note = models.CharField(max_length=250, blank=True)
    date = models.DateField(default=timezone.localdate)
    status = models.CharField(max_length=12)
    amount = models.PositiveBigIntegerField()  # paise
    # Signed changes per member, keyed by membership ID.
    changes = models.JSONField()
    loan = models.ForeignKey("self", null=True, on_delete=models.PROTECT)


class PendingAccess(models.Model):
    pool = models.ForeignKey(Pool, on_delete=models.CASCADE)
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    invited = models.BooleanField(default=False)
    role = models.CharField(max_length=12, default="member")

    class Meta:
        unique_together = ("pool", "user")
