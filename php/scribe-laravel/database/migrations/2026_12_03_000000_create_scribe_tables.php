<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The command log, its changes and the runs (ADR 0010, ADR 0013). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('scribe_commands', function (Blueprint $table) {
            $table->id();
            $table->string('scope');
            $table->unsignedBigInteger('seq');
            $table->string('command');
            $table->string('actor')->nullable();
            $table->uuid('group')->nullable();
            // The history entry: the group, or a new UUID for a command without a group.
            $table->string('entry')->index();
            $table->uuid('client_id')->nullable();
            $table->boolean('undone')->default(false);
            // The first answer of a write through the middleware, for a retry.
            $table->json('response')->nullable();
            $table->timestamps();
            $table->unique(['scope', 'seq']);
            $table->index(['actor', 'client_id']);
        });

        Schema::create('scribe_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('command_id')->constrained('scribe_commands')->cascadeOnDelete();
            $table->string('model');
            $table->string('object_id');
            $table->string('op', 6);
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->unsignedBigInteger('version_before')->nullable();
            $table->unsignedBigInteger('version_after')->nullable();
            // The version that the last undo wrote, for the check of a redo.
            $table->unsignedBigInteger('undo_version')->nullable();
            $table->index(['model', 'object_id']);
        });

        Schema::create('scribe_runs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('command');
            $table->json('arguments');
            $table->json('context');
            $table->string('status', 7);
            $table->float('progress')->nullable();
            $table->json('result')->nullable();
            $table->json('error')->nullable();
            $table->unsignedBigInteger('seq')->nullable();
            $table->string('actor')->nullable();
            $table->uuid('client_id')->nullable();
            $table->timestamps();
            $table->unique(['actor', 'client_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('scribe_runs');
        Schema::dropIfExists('scribe_changes');
        Schema::dropIfExists('scribe_commands');
    }
};
