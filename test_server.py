import unittest
from unittest.mock import patch
from io import BytesIO
import server
from django.test import Client


class GatewayTests(unittest.TestCase):
    def test_index(self):
        self.assertIn(b"window.django=true", Client().get("/").content)

    def test_validation(self):
        for url in ["/api/bad", "/api/route?path=oops", "/api/geo?path=other"]:
            self.assertEqual(Client().get(url).status_code, 400)

    @patch("server.urlopen", return_value=BytesIO(b'{"features":[]}'))
    def test_cached(self, provider):
        for _ in range(2):
            self.assertEqual(
                Client().get("/api/geo?q=example").json(), {"features": []}
            )
        provider.assert_called_once()

    @patch("server.urlopen", side_effect=OSError)
    def test_failure(self, provider):
        self.assertEqual(Client().get("/api/weather").status_code, 502)
