"use client";

import React from "react";

type Props = {
    className?: string;
    size?: number;
};

export function NextLogo({ className, size }: Props) {
    const style = !className && size ? { width: size, height: size } : undefined;
    return (
        <svg
            viewBox="0 0 128 128"
            className={className}
            style={style}
            aria-hidden
        >
            <path d="M64 0A64 64 0 0 0 0 64a64 64 0 0 0 64 64 64 64 0 0 0 35.508-10.838L47.014 49.34v40.238H38.4V38.4h10.768l57.125 73.584A64 64 0 0 0 128 64 64 64 0 0 0 64 0Zm17.777 38.4h8.534v48.776L81.777 75.97Zm24.18 73.92-.111.096a64 64 0 0 0 .111-.096z"></path>
        </svg>
    );
}


