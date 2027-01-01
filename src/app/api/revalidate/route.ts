import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.charulatalifestyle.com/api/v1';
const STAFF_ROLES = ['staff', 'admin', 'super_admin'];

/** The backend proves itself with REVALIDATION_SECRET (server-only env, never sent to the browser). */
const hasValidSecret = (secret: unknown): boolean => {
  const expected = process.env.REVALIDATION_SECRET;
  return Boolean(expected) && secret === expected;
};

/** The admin panel proves itself with the logged-in user's token, checked by the backend. */
const isStaffRequest = async (request: NextRequest): Promise<boolean> => {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return false;
  try {
    const res = await fetch(`${API_URL}/auth/profile`, {
      headers: { authorization },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const json = await res.json();
    return STAFF_ROLES.includes(json?.data?.user?.role);
  } catch {
    return false;
  }
};

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const secret =
      searchParams.get('secret') ||
      request.headers.get('x-revalidate-secret') ||
      body.secret;

    if (!hasValidSecret(secret) && !(await isStaffRequest(request))) {
      return NextResponse.json(
        { error: 'Invalid revalidation secret token' },
        { status: 401 }
      );
    }

    const pathsToRevalidate: string[] = [];
    const tagsToRevalidate: string[] = [];
    const revalType = searchParams.get('type') || body.type;

    // Collect paths from query params or body
    const paramPath = searchParams.get('path');
    if (paramPath) pathsToRevalidate.push(paramPath);

    if (body.path && typeof body.path === 'string') {
      pathsToRevalidate.push(body.path);
    }
    if (Array.isArray(body.paths)) {
      body.paths.forEach((p: string) => {
        if (p && typeof p === 'string') pathsToRevalidate.push(p);
      });
    }

    // Collect tags from query params or body
    const paramTag = searchParams.get('tag');
    if (paramTag) tagsToRevalidate.push(paramTag);

    if (body.tag && typeof body.tag === 'string') {
      tagsToRevalidate.push(body.tag);
    }
    if (Array.isArray(body.tags)) {
      body.tags.forEach((t: string) => {
        if (t && typeof t === 'string') tagsToRevalidate.push(t);
      });
    }

    if (pathsToRevalidate.length === 0 && tagsToRevalidate.length === 0) {
      return NextResponse.json(
        { error: 'No path or tag provided for revalidation' },
        { status: 400 }
      );
    }

    // Execute path revalidation
    for (const path of pathsToRevalidate) {
      try {
        if (revalType === 'page' || revalType === 'layout') {
          revalidatePath(path, revalType);
        } else {
          revalidatePath(path);
        }
      } catch (err) {
        console.error(`Failed to revalidate path: ${path}`, err);
      }
    }

    // Execute tag revalidation
    for (const tag of tagsToRevalidate) {
      try {
        (revalidateTag as any)(tag);
      } catch (err) {
        console.error(`Failed to revalidate tag: ${tag}`, err);
      }
    }

    return NextResponse.json({
      revalidated: true,
      revalidatedPaths: pathsToRevalidate,
      revalidatedTags: tagsToRevalidate,
      type: revalType || 'default',
      now: Date.now(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Error occurred during revalidation' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const secret =
      searchParams.get('secret') || request.headers.get('x-revalidate-secret');

    if (!hasValidSecret(secret) && !(await isStaffRequest(request))) {
      return NextResponse.json(
        { error: 'Invalid revalidation secret token' },
        { status: 401 }
      );
    }

    const path = searchParams.get('path');
    const tag = searchParams.get('tag');
    const type = searchParams.get('type') as 'page' | 'layout' | null;

    if (!path && !tag) {
      return NextResponse.json(
        { error: 'Please provide either a ?path= or a ?tag= query parameter' },
        { status: 400 }
      );
    }

    if (path) {
      if (type === 'page' || type === 'layout') {
        revalidatePath(path, type);
      } else {
        revalidatePath(path);
      }
    }
    if (tag) {
      (revalidateTag as any)(tag);
    }

    return NextResponse.json({
      revalidated: true,
      path: path || null,
      tag: tag || null,
      type: type || 'default',
      now: Date.now(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Error occurred during revalidation' },
      { status: 500 }
    );
  }
}
