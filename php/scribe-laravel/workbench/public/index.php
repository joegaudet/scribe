<?php

declare(strict_types=1);

use Illuminate\Http\Request;

/** @var \Illuminate\Foundation\Application $app */
$app = require __DIR__.'/../bootstrap.php';
$app->handleRequest(Request::capture());
