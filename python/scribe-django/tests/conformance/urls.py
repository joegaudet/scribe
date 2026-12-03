from django.urls import include, path

from .notes.views import reset

urlpatterns = [
    path("scribe/test/reset", reset),
    path("scribe/", include("scribe_django.urls")),
]
