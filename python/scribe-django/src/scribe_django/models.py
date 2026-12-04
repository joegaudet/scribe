"""The command log tables (ADR 0010) and the runs of commands (ADR 0013)."""

from django.core.serializers.json import DjangoJSONEncoder
from django.db import models


class CommandLog(models.Model):
    """One logged write. `seq` has no gaps in its scope. `group_key` is the history entry."""

    seq = models.PositiveBigIntegerField()
    scope = models.CharField(max_length=100, db_index=True)
    command = models.CharField(max_length=200)
    actor = models.CharField(max_length=200)
    client_id = models.CharField(max_length=36, null=True, blank=True)
    group = models.CharField(max_length=36, null=True, blank=True)
    group_key = models.CharField(max_length=140, db_index=True)
    undone = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["scope", "seq"], name="scribe_scope_seq")]
        indexes = [models.Index(fields=["actor", "client_id"], name="scribe_log_retry")]


class CommandChange(models.Model):
    """One change of a logged write. An update keeps only the changed fields."""

    log = models.ForeignKey(CommandLog, on_delete=models.CASCADE, related_name="changes")
    model = models.CharField(max_length=100)
    label = models.CharField(max_length=200)
    object_id = models.CharField(max_length=100)
    op = models.CharField(max_length=6)
    before = models.JSONField(null=True, encoder=DjangoJSONEncoder)
    after = models.JSONField(null=True, encoder=DjangoJSONEncoder)
    version_before = models.PositiveBigIntegerField(null=True)
    version_after = models.PositiveBigIntegerField(null=True)
    undo_version = models.PositiveBigIntegerField(null=True)

    class Meta:
        indexes = [models.Index(fields=["label", "object_id"], name="scribe_change_record")]


class CommandRun(models.Model):
    """One run of a command, for jobs and for retries with the same client id."""

    id = models.CharField(max_length=36, primary_key=True)
    command = models.CharField(max_length=200)
    arguments = models.JSONField(default=dict, encoder=DjangoJSONEncoder)
    context = models.JSONField(default=dict, encoder=DjangoJSONEncoder)
    actor = models.CharField(max_length=200)
    client_id = models.CharField(max_length=36, null=True, blank=True)
    status = models.CharField(max_length=8)
    progress = models.FloatField(null=True)
    result = models.JSONField(null=True, encoder=DjangoJSONEncoder)
    seq = models.PositiveBigIntegerField(null=True)
    error = models.JSONField(null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["actor", "client_id"], name="scribe_run_retry")]
