"""Regression checks for affiliation and availability transitions."""
import unittest
from refresh_daily import reconcile


def event(number,kind,team,stamp="2026-12-01",source=None,person=7):
    row=dict(id=number,typeDesc=kind,date=stamp,effectiveDate=stamp,person={"id":person},toTeam={"id":team})
    if source:
        row["fromTeam"]={"id":source}
    return row


class TransactionsTest(unittest.TestCase):
    parents={111:111,158:158,541:158,533:111}

    def run_events(self,events,roster=None):
        return reconcile(roster or {},events,self.parents,"2026-12-10",{695})

    def test_release_overrides_stale_roster(self):
        members,status,evidence,_=self.run_events([event(1,"Released",541)],{7:158})
        self.assertNotIn(7,members)
        self.assertEqual(status[7],"free")
        self.assertEqual(evidence[7],["2026-12-01","Released"])

    def test_signing_closes_availability_and_records_acquisition(self):
        rows=[event(1,"Declared Free Agency",541),event(2,"Signed as Free Agent",533,"2026-12-02")]
        members,status,_,acquired=self.run_events(rows)
        self.assertEqual((members[7],status[7]),(111,"signed"))
        self.assertEqual(acquired[7][0]["org"],111)

    def test_internal_assignment_is_not_acquisition(self):
        _,_,_,acquired=self.run_events([event(1,"Assigned",533,source=111)],{7:111})
        self.assertFalse(acquired[7])

    def test_trade_moves_membership(self):
        members,_,_,acquired=self.run_events([event(1,"Trade",111,source=158)],{7:158})
        self.assertEqual(members[7],111)
        self.assertEqual(len(acquired[7]),1)

    def test_winter_release_does_not_release_affiliated_player(self):
        members,status,_,_=self.run_events([event(1,"Released",695)],{7:158})
        self.assertEqual(members[7],158)
        self.assertNotIn(7,status)

    def test_winter_signing_keeps_affiliated_rights(self):
        members,_,_,_=self.run_events([event(1,"Signed as Free Agent",695)],{7:158})
        self.assertEqual(members[7],158)

    def test_foreign_contract_closes_free_agency(self):
        _,status,_,_=self.run_events([event(1,"Released",541),event(2,"Signed as Free Agent",999)])
        self.assertEqual(status[7],"other_contract")

    def test_future_transactions_are_excluded(self):
        _,status,_,_=self.run_events([event(1,"Released",541),event(2,"Signed as Free Agent",111,"2026-12-11")])
        self.assertEqual(status[7],"free")


if __name__=="__main__":
    unittest.main()
