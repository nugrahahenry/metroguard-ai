"""Unit regression tests; fixtures are synthetic except the published hash algorithm example."""
import tempfile
import unittest
from pathlib import Path

from research_studio.evidence import EvidenceError, blob_sha, read_verified, one, number, agree, integer, SOURCES, load_evidence


class ResearchStudioTest(unittest.TestCase):
    def test_git_blob_known(self):
        self.assertEqual(blob_sha(b"hello\n"), "ce013625030ba8dba906f756967f9e9ca394464a")

    def test_verified_crlf_and_tamper(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "sample.csv"
            path.write_bytes(b"a,b\r\n1,2\r\n")
            expected = blob_sha(b"a,b\n1,2\n")
            self.assertEqual(read_verified(root, "sample.csv", expected), "a,b\n1,2\n")
            path.write_bytes(b"a,b\n1,3\n")
            with self.assertRaises(EvidenceError):
                read_verified(root, "sample.csv", expected)

    def test_scope_select(self):
        rows = [{"model":"R2", "scope":"native"}, {"model":"R2", "scope":"common"}]
        self.assertEqual(one(rows, model="R2", scope="native"), rows[0])
        with self.assertRaises(EvidenceError): one(rows, model="R2")
        with self.assertRaises(EvidenceError): one(rows, model="missing")

    def test_repository_frozen_evidence(self):
        root = Path(__file__).resolve().parents[1]
        if not any((root / relative).exists() for relative, _ in SOURCES.values()):
            self.skipTest("No repository evidence in standalone package")
        e = load_evidence(root)
        self.assertEqual(e.selected["model"], "M01_R2_residual_k3")
        self.assertEqual(len(e.events), 4)
        self.assertEqual(len(e.recovery), 8)

    def test_numeric_errors(self):
        with self.assertRaises(EvidenceError): number({"x":"NaN"}, "x")
        with self.assertRaises(EvidenceError): integer({"x":"1.5"}, "x")
        with self.assertRaises(EvidenceError): integer({"x":"-1"}, "x")
        with self.assertRaises(EvidenceError): agree("coverage", .2, .3)
        agree("floating point", .1 + .2, .3)

if __name__ == "__main__":
    unittest.main()
