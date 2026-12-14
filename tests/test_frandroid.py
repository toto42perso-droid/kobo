import unittest
from scripts.frandroid import parse_feed


class FrandroidTest(unittest.TestCase):
    def test_official_feed(self):
        items = parse_feed(b'''<rss><channel><item><title>Frandroid &amp; tech</title>
        <description><![CDATA[<p>Un article</p>]]></description>
        <link>https://www.frandroid.com/tech</link><pubDate>Mon, 07 Dec 2026</pubDate>
        </item><item><title>Autre source</title><link>https://example.org/</link></item>
        </channel></rss>''')
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['title'], 'Frandroid & tech')
        self.assertEqual(items[0]['summary'], 'Un article')

    def test_invalid_feed_is_not_published(self):
        with self.assertRaises(ValueError):
            parse_feed(b'<rss><channel/></rss>')


if __name__ == '__main__':
    unittest.main()
