from django.urls import path, re_path
from django.views.static import serve
from django.conf import settings
from ledger.views import api

dist = settings.BASE_DIR / "web/dist"
urlpatterns = [
    path("api/<str:action>", api),
    path("", serve, {"document_root": dist, "path": "index.html"}),
    re_path(r"^assets/(?P<path>.+)$", serve, {"document_root": dist / "assets"}),
]
