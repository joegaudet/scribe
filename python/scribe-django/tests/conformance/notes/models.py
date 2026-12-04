from django.db import models


class Note(models.Model):
    id = models.IntegerField(primary_key=True)
    title = models.CharField(max_length=80)
    body = models.TextField(blank=True, default="")
    version = models.PositiveIntegerField(default=1)
