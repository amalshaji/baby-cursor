import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    // Get the API key from environment variables
    const apiKey = process.env.CEREBRAS_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "CEREBRAS_API_KEY environment variable is not set" },
        { status: 500 },
      );
    }

    // Get the request body
    const body = await request.text();

    // Forward safe headers from the original request
    const headers = new Headers();
    request.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      // Only forward specific safe headers
      if (
        lowerKey === "content-type" ||
        lowerKey === "accept" ||
        lowerKey === "user-agent" ||
        lowerKey.startsWith("x-") ||
        lowerKey === "cache-control"
      ) {
        headers.set(key, value);
      }
    });

    // Add server-side authorization
    headers.set("Authorization", `Bearer ${apiKey}`);
    // Ensure content type is set
    headers.set("Content-Type", "application/json");

    // Make the request to Cerebras API
    const response = await fetch(
      "https://api.cerebras.ai/v1/chat/completions",
      {
        method: "POST",
        headers,
        body,
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Cerebras API error:", response.status, errorText);
      return NextResponse.json(
        {
          error: `Cerebras API error: ${response.status} ${response.statusText}`,
        },
        { status: response.status },
      );
    }

    // Handle streaming responses
    if (response.body) {
      // Create safe response headers (exclude compression and transfer headers)
      const responseHeaders = new Headers();

      response.headers.forEach((value, key) => {
        const lowerKey = key.toLowerCase();
        // Skip problematic headers that can cause decoding issues
        if (
          lowerKey !== "content-encoding" &&
          lowerKey !== "content-length" &&
          lowerKey !== "transfer-encoding" &&
          lowerKey !== "connection" &&
          lowerKey !== "upgrade"
        ) {
          responseHeaders.set(key, value);
        }
      });

      // Ensure CORS headers are set for browser requests
      responseHeaders.set("Access-Control-Allow-Origin", "*");
      responseHeaders.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS",
      );
      responseHeaders.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization",
      );

      // Return a streaming response with proper headers
      return new NextResponse(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    }

    // Handle non-streaming responses (fallback)
    const responseText = await response.text();
    const responseHeaders = new Headers();

    response.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      // Skip problematic headers
      if (
        lowerKey !== "content-encoding" &&
        lowerKey !== "content-length" &&
        lowerKey !== "transfer-encoding" &&
        lowerKey !== "connection" &&
        lowerKey !== "upgrade"
      ) {
        responseHeaders.set(key, value);
      }
    });

    // Set content length for non-streaming responses
    responseHeaders.set(
      "Content-Length",
      Buffer.byteLength(responseText, "utf8").toString(),
    );

    // Ensure CORS headers
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS",
    );
    responseHeaders.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization",
    );

    return new NextResponse(responseText, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    const errorName = error instanceof Error ? error.name : "Error";
    const errorCause = error instanceof Error && error.cause ? String(error.cause) : undefined;
    console.error("Cerebras API proxy error:", { name: errorName, message: errorMessage, cause: errorCause });
    return NextResponse.json(
      {
        error: "Internal server error",
        details: errorMessage || "Fetch failed - check CEREBRAS_API_KEY is set",
        name: errorName,
      },
      { status: 500 },
    );
  }
}

// Handle CORS preflight requests
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
    },
  });
}

// Handle other HTTP methods by forwarding to the appropriate handler
export async function GET(request: NextRequest) {
  return handleRequest(request, "GET");
}

export async function PUT(request: NextRequest) {
  return handleRequest(request, "PUT");
}

export async function DELETE(request: NextRequest) {
  return handleRequest(request, "DELETE");
}

export async function PATCH(request: NextRequest) {
  return handleRequest(request, "PATCH");
}

async function handleRequest(request: NextRequest, method: string) {
  try {
    // Get the API key from environment variables
    const apiKey = process.env.CEREBRAS_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "CEREBRAS_API_KEY environment variable is not set" },
        { status: 500 },
      );
    }

    const body =
      method === "GET" || method === "DELETE"
        ? undefined
        : await request.text();

    // Forward safe headers only
    const headers = new Headers();
    request.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (
        lowerKey === "content-type" ||
        lowerKey === "accept" ||
        lowerKey === "user-agent" ||
        lowerKey.startsWith("x-") ||
        lowerKey === "cache-control"
      ) {
        headers.set(key, value);
      }
    });

    // Add server-side authorization
    headers.set("Authorization", `Bearer ${apiKey}`);

    const response = await fetch(
      "https://api.cerebras.ai/v1/chat/completions",
      {
        method,
        headers,
        body,
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Cerebras API error:", response.status, errorText);
      return NextResponse.json(
        {
          error: `Cerebras API error: ${response.status} ${response.statusText}`,
        },
        { status: response.status },
      );
    }

    if (response.body) {
      const responseHeaders = new Headers();

      response.headers.forEach((value, key) => {
        const lowerKey = key.toLowerCase();
        if (
          lowerKey !== "content-encoding" &&
          lowerKey !== "content-length" &&
          lowerKey !== "transfer-encoding" &&
          lowerKey !== "connection" &&
          lowerKey !== "upgrade"
        ) {
          responseHeaders.set(key, value);
        }
      });

      responseHeaders.set("Access-Control-Allow-Origin", "*");
      responseHeaders.set(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS",
      );
      responseHeaders.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization",
      );

      return new NextResponse(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    }

    const responseText = await response.text();
    const responseHeaders = new Headers();

    response.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (
        lowerKey !== "content-encoding" &&
        lowerKey !== "content-length" &&
        lowerKey !== "transfer-encoding" &&
        lowerKey !== "connection" &&
        lowerKey !== "upgrade"
      ) {
        responseHeaders.set(key, value);
      }
    });

    responseHeaders.set(
      "Content-Length",
      Buffer.byteLength(responseText, "utf8").toString(),
    );
    responseHeaders.set("Access-Control-Allow-Origin", "*");
    responseHeaders.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, DELETE, OPTIONS",
    );
    responseHeaders.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization",
    );

    return new NextResponse(responseText, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    const errorName = error instanceof Error ? error.name : "Error";
    const errorCause = error instanceof Error && error.cause ? String(error.cause) : undefined;
    console.error("Cerebras API proxy error:", { name: errorName, message: errorMessage, cause: errorCause });
    return NextResponse.json(
      {
        error: "Internal server error",
        details: errorMessage || "Fetch failed - check CEREBRAS_API_KEY is set",
        name: errorName,
      },
      { status: 500 },
    );
  }
}
