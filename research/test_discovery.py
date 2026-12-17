"""Script-free public discovery pages use stable IDs and reviewed public fields."""
import unittest
from xml.etree import ElementTree

from discovery import attach, HOST
from test_export import export_fixture


class Discovery(unittest.TestCase):
    def setUp(self):
        self.output = {"index.html": b"<footer>", "robots.txt": b"User-agent: *\n"}
        self.data = export_fixture()

    def test_stable_pages_and_escaped_content(self):
        player = self.data["players"][0]
        player.update(id=660271, name="O & <Test>", ranks=[95, 10, 30], values=[.1, .2, .3],
                      level="MLB", sample=301, performanceYear=2026, private="local-only")
        self.data["players"].append(dict(player, role="Starter"))
        attach(self.data, self.output)
        self.assertEqual(len([p for p in self.output if p.startswith("team-")]), 30)
        html = self.output["player-660271.html"].decode()
        self.assertIn("O &amp; &lt;Test&gt;", html)
        self.assertNotIn("local-only", html)
        self.assertNotIn("<script", html)
        for role in ("Hitter", "Starter"):
            self.assertIn("/#player/660271%2F" + role, html)
        urls = [e.text for e in ElementTree.fromstring(self.output["sitemap.xml"]).iterfind(".//{*}loc")]
        self.assertEqual(len(set(urls)), 33)
        for url in urls:
            self.assertTrue(url.startswith(HOST + "/"))
            name = url.removeprefix(HOST + "/")
            if name:
                self.assertIn(f'href="{url}"', self.output[name + ".html"].decode())
        self.assertIn(b"/sitemap.xml", self.output["robots.txt"])

    def test_unavailable_player_is_not_indexed(self):
        self.data["players"][0].update(id=660271, discoverable=False)
        attach(self.data, self.output)
        self.assertNotIn("player-660271.html", self.output)
        self.assertNotIn(b"660271", self.output["sitemap.xml"])
