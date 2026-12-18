import json
import os
import subprocess
from unittest import skipUnless

from django.test import TestCase, LiveServerTestCase, Client
from django.conf import settings


class LedgerFixture(TestCase):
    def post(self, action, code=200, **data):
        response = self.client.post("/api/" + action, json.dumps(data), content_type="application/json")
        self.assertEqual(response.status_code, code, response.content)
        return response.json()

    def signup(self, phone):
        self.post("signup", name="User", phone=phone, password="password1", confirm="password1")

    def setUp(self):
        self.signup("9876543210")
        state = self.post("pool", name="Family")
        self.pool, self.me = state["pool"], state["me"]


class LedgerTests(LedgerFixture):
    def test_request(self):
        admin = self.client
        self.client = Client()
        self.signup("9876543212")
        state = self.post("request", pool=self.pool)
        self.assertFalse(state["pools"])
        pending = state["access"][0]["id"]
        self.post("request", 400, pool=self.pool)
        self.post("accept", 400, pool=self.pool, id=pending)
        self.post("cancel", pool=self.pool, id=pending)
        pending = self.post("request", pool=self.pool)["access"][0]["id"]
        self.client = admin
        self.post("decline", pool=self.pool, id=pending)
        self.post("accept", 400, pool=self.pool, id=pending)

    def test_loan(self):
        state = self.post("entry", pool=self.pool, kind="Loan", amount=1501, title="Bike", member=self.me)
        loan = state["entries"][0]["id"]
        data = dict(pool=self.pool, kind="Repayment", title="Bike", loan=loan)
        self.post("entry", amount=1500, **data)
        self.post("entry", 400, amount=2, **data)
        state = self.post("entry", amount=1, **data)
        self.assertEqual(sum(sum(e["changes"].values()) for e in state["entries"]), 0)

    def test_roles_and_split(self):
        admin = self.client
        self.client = Client()
        self.signup("9876543211")
        self.assertEqual(self.client.get(f"/api/state?pool={self.pool}").status_code, 400)
        member = self.client
        self.client = admin
        response = self.post("invite", pool=self.pool, phone="9876543211", role="member")
        self.assertEqual(len(response["members"]), 1)
        invite = response["review"][0]["id"]
        self.post("accept", 400, pool=self.pool, id=invite)
        self.client = member
        other = self.post("accept", pool=self.pool, id=invite)["me"]
        data = dict(pool=self.pool, kind="Expense", title="Food", amount=301, member=self.me)
        self.post("entry", 400, split={self.me: 150}, **data)
        entry = self.post("entry", split={self.me: 150, other: 151}, **data)["entries"][0]
        self.assertEqual(entry["status"], "pending")
        self.post("approved", 400, pool=self.pool, id=entry["id"])
        self.client = admin
        self.post("approved", pool=self.pool, id=entry["id"])
        self.post("rejected", 400, pool=self.pool, id=entry["id"])
        result = self.post("entry", pool=self.pool, kind="Settlement", member=other,
                           other=self.me, amount=50, title="Paid")
        self.assertEqual(sum(result["entries"][0]["changes"].values()), 0)


@skipUnless(os.getenv("BROWSER_TEST"), "Set BROWSER_TEST=1 to test the built UI")
class BrowserTest(LiveServerTestCase):
    def test_ui(self):
        subprocess.run(["node", "smoke.mjs", self.live_server_url],
                       cwd=settings.BASE_DIR / "web", check=True)
