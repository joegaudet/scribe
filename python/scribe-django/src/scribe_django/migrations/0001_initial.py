# Made by `makemigrations` (Django 6.1).

import django.core.serializers.json
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
    ]

    operations = [
        migrations.CreateModel(
            name='CommandLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('seq', models.PositiveBigIntegerField()),
                ('scope', models.CharField(db_index=True, max_length=100)),
                ('command', models.CharField(max_length=200)),
                ('actor', models.CharField(max_length=200)),
                ('client_id', models.CharField(blank=True, max_length=36, null=True)),
                ('group', models.CharField(blank=True, max_length=36, null=True)),
                ('group_key', models.CharField(db_index=True, max_length=140)),
                ('undone', models.BooleanField(default=False)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'indexes': [models.Index(fields=['actor', 'client_id'], name='scribe_log_retry')],
                'constraints': [models.UniqueConstraint(fields=('scope', 'seq'), name='scribe_scope_seq')],
            },
        ),
        migrations.CreateModel(
            name='CommandRun',
            fields=[
                ('id', models.CharField(max_length=36, primary_key=True, serialize=False)),
                ('command', models.CharField(max_length=200)),
                ('arguments', models.JSONField(default=dict, encoder=django.core.serializers.json.DjangoJSONEncoder)),
                ('context', models.JSONField(default=dict, encoder=django.core.serializers.json.DjangoJSONEncoder)),
                ('actor', models.CharField(max_length=200)),
                ('client_id', models.CharField(blank=True, max_length=36, null=True)),
                ('status', models.CharField(max_length=8)),
                ('progress', models.FloatField(null=True)),
                ('result', models.JSONField(encoder=django.core.serializers.json.DjangoJSONEncoder, null=True)),
                ('seq', models.PositiveBigIntegerField(null=True)),
                ('error', models.JSONField(null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'indexes': [models.Index(fields=['actor', 'client_id'], name='scribe_run_retry')],
            },
        ),
        migrations.CreateModel(
            name='CommandChange',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('model', models.CharField(max_length=100)),
                ('label', models.CharField(max_length=200)),
                ('object_id', models.CharField(max_length=100)),
                ('op', models.CharField(max_length=6)),
                ('before', models.JSONField(encoder=django.core.serializers.json.DjangoJSONEncoder, null=True)),
                ('after', models.JSONField(encoder=django.core.serializers.json.DjangoJSONEncoder, null=True)),
                ('version_before', models.PositiveBigIntegerField(null=True)),
                ('version_after', models.PositiveBigIntegerField(null=True)),
                ('undo_version', models.PositiveBigIntegerField(null=True)),
                ('log', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='changes', to='scribe.commandlog')),
            ],
            options={
                'indexes': [models.Index(fields=['label', 'object_id'], name='scribe_change_record')],
            },
        ),
    ]
