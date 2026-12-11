"""Fixtures for scorer behavior only, never performance evidence."""
from pathlib import Path
import importlib.util
import unittest
spec=importlib.util.spec_from_file_location('world_perf_score',Path(__file__).with_name('score.py'));score=importlib.util.module_from_spec(spec);spec.loader.exec_module(score)

def fixture(keys):
    return {'idleStart':{'epoch':0}, 'idleEnd':{'epoch':10000},'frames':[[i*10,32,800,600,k,[1,1,1]] for i,k in enumerate(keys)]}
class Scorer(unittest.TestCase):
    def test_wrong_geometry_is_not_roundable(self):
        p=score.pair(fixture([16000]*30),fixture([16001]*30))
        self.assertFalse(p['qualified']);self.assertEqual(p['matchedIntervals'],0)
    def test_all_matched_including_slow_tail(self):
        a=fixture([16000]*41);b=fixture([16000]*41)
        for i in range(38,len(b['frames'])):b['frames'][i][0]+=1000*(i-37)
        p=score.pair(a,b)
        self.assertTrue(p['qualified']);self.assertEqual(p['matched'][0]['p95'],10);self.assertEqual(p['matched'][1]['p95'],1010)
    def test_few_matched_intervals_do_not_qualify(self):
        p=score.pair(fixture([1]*10+[2]*50),fixture([1]*60))
        self.assertEqual(p['matchedIntervals'],9);self.assertFalse(p['qualified'])
    def test_daylight_is_part_of_key(self):
        a,b=fixture([1]*31),fixture([1]*31)
        for row in b['frames']:row[5]=None
        self.assertFalse(score.pair(a,b)['qualified'])
if __name__=='__main__':unittest.main()
