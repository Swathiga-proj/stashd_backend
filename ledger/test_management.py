from django.test import Client
from .tests import LedgerFixture


class ManagementTests(LedgerFixture):
    def test_update_and_cancel(self):
        loan = dict(pool=self.pool, kind="Loan", amount=5000, member=self.me, title="Bike")
        key = self.post("entry", **loan)["entries"][0]["id"]
        pay = dict(pool=self.pool, kind="Repayment", amount=3000, loan=key, title="Bike")
        payment = self.post("entry", **pay)["entries"][0]["id"]
        self.post("edit-entry", 400, id=key, **dict(loan, amount=2000))
        self.post("edit-entry", 400, id=payment, **dict(pay, amount=5001))
        self.post("edit-entry", id=payment, **dict(pay, amount=3500))
        result = self.post("edit-entry", id=key, **dict(loan, title="Trip", amount=4500))
        self.assertEqual([e["title"] for e in result["entries"]], ["Trip", "Trip"])
        self.assertEqual(sum(sum(e["changes"].values()) for e in result["entries"]), -1000)
        self.assertFalse(self.post("delete-entry", pool=self.pool, id=key)["entries"])
        self.post("delete-entry", 400, pool=self.pool, id=key)
        self.post("delete-pool", 400, pool=self.pool, confirm="wrong")
        self.assertFalse(self.post("delete-pool", pool=self.pool, confirm="Family")["pools"])

    def test_access(self):
        admin = self.client
        self.post("settings", name="Home", allow_requests=False, pool=self.pool)
        guest = self.client = Client()
        self.signup("9000000001")
        self.post("request", 400, pool=self.pool)
        self.client = admin
        invite = self.post("invite", pool=self.pool, role="member", phone="9000000001")["review"][0]
        self.client = guest
        member = self.post("accept", id=invite["id"], pool=self.pool)["me"]
        self.post("delete-pool", 400, pool=self.pool, confirm="Home")
        data = dict(pool=self.pool, kind="Income", amount=500, member=member, title="Cash")
        entry = self.post("entry", **data)["entries"][0]
        self.post("edit-entry", id=entry["id"], **dict(data, amount=800))
        self.client = admin
        self.post("approved", pool=self.pool, id=entry["id"])
        self.client = guest
        self.post("delete-entry", 400, pool=self.pool, id=entry["id"])
        self.client = admin
        self.post("role", pool=self.pool, id=member, role="viewer")
        self.client = guest
        self.post("entry", 400, **data)
        self.client = admin
        self.post("remove", 400, pool=self.pool, id=self.me)
        result = self.post("remove", pool=self.pool, id=member)
        self.assertEqual(result["entries"][0]["amount"], 800)
        self.client = guest
        self.assertFalse(self.client.get("/api/state").json()["pools"])
        self.assertEqual(self.client.get(f"/api/state?pool={self.pool}").status_code, 400)

    def test_profile(self):
        data = dict(phone="9999999991", name="Name", password="newpassword", confirm="newpassword")
        self.post("profile", 400, **data)
        self.post("profile", current="password1", **data)
        self.assertEqual(self.client.get("/api/state").json()["user"], "Name")
        self.post("logout")
        self.post("login", phone=data["phone"], password=data["password"])
