from django.urls import path

from . import views

app_name = "scribe"

urlpatterns = [
    path("commands", views.commands, name="commands"),
    path("commands/<str:id>/options", views.options, name="options"),
    path("command-runs", views.command_runs, name="command-runs"),
    path("command-runs/<str:id>", views.command_run, name="command-run"),
    path("history-entries", views.history_entries, name="history-entries"),
    path("undos", views.undos, name="undos"),
    path("redos", views.redos, name="redos"),
    path("search-results", views.search_results, name="search-results"),
    path("search-tokens", views.search_tokens, name="search-tokens"),
]
