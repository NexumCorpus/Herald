import hashlib
import pathlib
import tempfile
import unittest

import torch
from safetensors.torch import save_file

from weight_overlay import TARGET, apply_overlay, verify_overlay


class OverlayTest(unittest.TestCase):
    def setUp(self):
        self.parent = {TARGET: torch.ones(4, 8), 'head.bias': torch.zeros(2)}

    def verify(self, candidate, change_hash=False):
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / 'local.safetensors'
            save_file(candidate, str(f))
            h = hashlib.sha256(f.read_bytes()).hexdigest() if not change_hash else '0' * 64
            return verify_overlay(f, h, self.parent)

    def candidate(self, scale=1.1):
        return {**self.parent, TARGET: self.parent[TARGET] * scale}

    def test_verified_and_reversible(self):
        patch, ratio = self.verify(self.candidate())
        w = torch.nn.Parameter(self.parent[TARGET].clone())
        self.assertAlmostEqual(ratio, .1, places=5)
        with apply_overlay(w, self.parent[TARGET], patch):
            self.assertTrue(torch.equal(w, patch))
        self.assertTrue(torch.equal(w, self.parent[TARGET]))

    def test_rollback_on_failure(self):
        w = torch.nn.Parameter(self.parent[TARGET].clone())
        with self.assertRaisesRegex(RuntimeError, 'inference failed'):
            with apply_overlay(w, self.parent[TARGET], self.candidate()[TARGET]):
                raise RuntimeError('inference failed')
        self.assertTrue(torch.equal(w, self.parent[TARGET]))

    def test_scope_digest_and_magnitude(self):
        bad = [
            ({**self.candidate(), 'head.bias': torch.ones(2)}, False),
            (self.candidate(), True),
            (self.candidate(1.4), False),
            (self.candidate(float('nan')), False),
            ({**self.candidate(), TARGET: torch.ones(8, 4)}, False),
        ]
        for candidate, bad_hash in bad:
            with self.subTest(bad_hash=bad_hash):
                with self.assertRaises(ValueError):
                    self.verify(candidate, bad_hash)

    def test_wrong_live_parent_cannot_be_overwritten(self):
        w = torch.nn.Parameter(torch.ones(4, 8) * 3)
        with self.assertRaises(ValueError):
            with apply_overlay(w, self.parent[TARGET], self.candidate()[TARGET]):
                self.fail('Ran inference on the wrong model instance')
        self.assertTrue(torch.equal(w, torch.ones(4, 8) * 3))


if __name__ == '__main__':
    unittest.main()
