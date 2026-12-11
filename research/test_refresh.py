"""Regression checks for affiliation and availability transitions."""
import unittest
from refresh_daily import reconcile, add_projections


def event(number,kind,team,stamp="2026-12-01",source=None,person=7):
    row=dict(id=number,typeDesc=kind,date=stamp,effectiveDate=stamp,person={"id":person},toTeam={"id":team})
    if source:
        row["fromTeam"]={"id":source}
    return row


class TransactionsTest(unittest.TestCase):
    parents={111:111,158:158,541:158,533:111}

    def run_events(self,events,roster=None):
        return reconcile(roster or {},events,self.parents,"2026-12-10",{695})

    def test_retirement_survives_admin_moves_until_new_contract(self):
        retired=dict(event(1,"Status Change",111),description="Club placed player on the retired list.")
        rows=[retired,event(2,"Assigned",533),event(3,"Released",533)]
        members,status,_,_=self.run_events(rows,{7:111})
        self.assertEqual(status[7],"retired")
        self.assertNotIn(7,members)
        members,status,_,_=self.run_events(rows+[event(4,"Signed as Free Agent",158)])
        self.assertEqual((members[7],status[7]),(158,"signed"))

    def test_rehab_is_not_retirement(self):
        from explorer_data import mark_absences
        row=dict(event(1,"Assigned",533),description="Sent player on a rehab assignment.")
        player=dict(id=7,performanceYear=2025)
        snapshot=dict(season=2026,dates=["2026-12-10"],players=[player])
        mark_absences(snapshot,[row])
        self.assertEqual(player["injuryHistory"],row["date"])
        self.assertEqual(self.run_events([row])[0][7],111)

    def test_market_projections(self):
        p=dict(name="Test Player",id=1,free=True)
        line=dict(playerName=p["name"],free_agent_status="IS_FA",med_years=3,med_aav=9000000,war_proj=0)
        add_projections([p],[line],2027)
        self.assertEqual(p["projection"],dict(year=2027,years=3,aav=9000000,war=0))
        add_projections([p,dict(p,id=2)],[line],2027)
        self.assertNotIn("projection",p)
        add_projections([p],[dict(line,team_new="Example")],2027)
        self.assertNotIn("projection",p)
        add_projections([p],[dict(line,war_proj=-0.4,med_aav=None)],2027)
        self.assertEqual(p["projection"],dict(year=2027,years=3,war=-0.4))
        p["free"]=False
        add_projections([p],[line],2027)
        self.assertNotIn("projection",p)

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
