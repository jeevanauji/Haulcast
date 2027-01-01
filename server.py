import os, re, secrets, json, logging
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen, Request
from django.conf import settings
from django.core.wsgi import get_wsgi_application
from django.http import HttpResponse, JsonResponse
from django.urls import path
from django.views.decorators.http import require_GET
from django.views.decorators.cache import cache_page
from whitenoise import WhiteNoise

ROOT = Path(__file__).resolve().parent / "dist"
settings.configure(
    SECURE_REFERRER_POLICY="strict-origin-when-cross-origin",
    SECRET_KEY=os.getenv("SECRET_KEY") or secrets.token_hex(32),
    ROOT_URLCONF=__name__,
    ALLOWED_HOSTS=os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(
        ","
    ),
    MIDDLEWARE=[
        "django.middleware.common.CommonMiddleware",
        "django.middleware.security.SecurityMiddleware",
    ],
)
SERVICES = {
    "route": "https://router.project-osrm.org/route/v1/driving/",
    "geo": "https://photon.komoot.io/api/",
    "weather": "https://api.open-meteo.com/v1/forecast",
}


logger = logging.getLogger("haulcast")
CITY_SEARCH = "https://geocoding-api.open-meteo.com/v1/search"


def fetch_json(url, timeout):
    req = Request(url, headers={"User-Agent": "Haulcast/1.0 route planner"})
    with urlopen(req, timeout=timeout) as response:
        return json.load(response)


def backup_city(query):
    # Match city names only. Never replace a specific street with a city center.
    name, *qualifiers = [part.strip().casefold() for part in query.split(",")]
    args = {"name": name, "count": 20, "language": "en", "format": "json"}
    result = fetch_json(CITY_SEARCH + "?" + urlencode(args), 8)
    features = []
    for city in result.get("results", []):
        if city.get("name", "").casefold() != name:
            continue
        if not city.get("feature_code", "").startswith("PPL"):