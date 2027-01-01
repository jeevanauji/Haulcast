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
            continue
        regions = {city.get(k, "").casefold() for k in ("country", "country_code", "admin1", "admin2")}
        if not all(q in regions for q in qualifiers):
            continue
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [city["longitude"], city["latitude"]]},
            "properties": {"name": city["name"], "country": city.get("country"), "source": "Open-Meteo"},
        })
        break
    return {"type": "FeatureCollection", "features": features}


@require_GET
@cache_page(600)
def api(request, kind):
    params = request.GET.dict()
    suffix = params.pop("path", "")
    if (
        kind not in SERVICES
        or len(request.get_full_path()) > 3500
        or (kind != "route" and suffix)
        or (kind == "route" and not re.fullmatch(r"[-\d.,]+(;[-\d.,]+){1,2}", suffix))
    ):
        return JsonResponse({"error": "Invalid request"}, status=400)
    try:
        url = SERVICES[kind] + suffix + "?" + urlencode(params)
        if kind == "geo":
            query = params.get("q", "").strip()
            if not query or len(query) > 250:
                return JsonResponse({"error": "Enter a location"}, status=400)
            try:
                payload = fetch_json(url, 6)
            except (OSError, ValueError) as exc:
                logger.warning("Photon failed (%s, HTTP %s), trying Open-Meteo",
                               type(exc).__name__, getattr(exc, "code", "unknown"))
                payload = backup_city(query)
        else:
            payload = fetch_json(url, 25)
        return JsonResponse(payload, safe=False)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        logger.warning("%s failed (%s, HTTP %s)", kind, type(exc).__name__, getattr(exc, "code", "unknown"))
        return JsonResponse({"error": "Provider unavailable"}, status=502)


def index(request):
    return HttpResponse(
        (ROOT / "index.html")
        .read_text()
        .replace(
            '<div id="root">', '<script>window.django=true</script><div id="root">'
        )
    )


urlpatterns = [path("", index), path("api/<str:kind>", api)]
application = WhiteNoise(get_wsgi_application(), root=str(ROOT), index_file=False)


if __name__ == "__main__":
    from wsgiref.simple_server import make_server

    print("Running at http://127.0.0.1:8000")
    make_server("127.0.0.1", 8000, application).serve_forever()
