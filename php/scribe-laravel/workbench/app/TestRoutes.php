<?php

declare(strict_types=1);

namespace Workbench\App;

use Closure;
use Illuminate\Auth\GenericUser;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * The test middleware of the conformance app. It sets the user from `X-Test-User` (Ada when
 * the header is absent), and works one queued job before a poll of a run. It is global
 * middleware, so it runs before the route middleware.
 */
final class TestRoutes
{
    public function handle(Request $request, Closure $next): Response
    {
        $name = $request->headers->get('X-Test-User') ?: 'ada';
        Auth::setUser(new GenericUser(['id' => $name, 'name' => $name]));
        if ($request->isMethod('GET') && $request->is('scribe/command-runs/*')) {
            ConformanceApp::workOneJob();
        }

        return $next($request);
    }
}
