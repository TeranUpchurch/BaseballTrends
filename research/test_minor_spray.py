import unittest
from minor_spray import located
from park_lab import effects_for
from collections import Counter, defaultdict


class SprayTests(unittest.TestCase):
    def test_regular_games_only_and_one_contact_per_pitch(self):
        row=dict(game_pk="2",game_type="R",type="X",batter="11",at_bat_number="3",
                 pitch_number="2",hc_x="125",hc_y="100",launch_speed="82",
                 launch_angle="14",events="single")
        bad=[dict(row,game_pk="9"),dict(row,game_type="S"),dict(row,launch_speed="")]
        self.assertEqual(list(located(bad+[row,row],{"2"},set())),[(11,[0,247,82,14,1])])

    def test_missing_comparables_are_neutral(self):
        points=[[0,200,80,1,4]]
        delta=effects_for(points,[],defaultdict(Counter),defaultdict(Counter))
        self.assertEqual(delta,[[0]*30 for _ in range(30)])
