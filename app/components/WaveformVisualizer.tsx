"use client";

import React, { useRef, useEffect } from 'react';

interface WaveformVisualizerProps {
    isRecording: boolean;
    waveformData?: number[];
    className?: string;
}

export default function WaveformVisualizer({
    isRecording,
    waveformData = [],
    className = ""
}: WaveformVisualizerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationFrameRef = useRef<number | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Set canvas size to match display size for proper scaling
        const updateCanvasSize = () => {
            const rect = canvas.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                canvas.width = rect.width;
                canvas.height = rect.height;
            } else {
                // Fallback dimensions if getBoundingClientRect returns 0
                canvas.width = 240;
                canvas.height = 32;
            }
        };

        // Use a small timeout to ensure the element is properly rendered
        setTimeout(updateCanvasSize, 0);

        const draw = () => {
            const { width, height } = canvas;

            // Clear canvas
            ctx.clearRect(0, 0, width, height);

            if (!isRecording || !waveformData || waveformData.length === 0) {
                // Show static horizontal line when not recording
                ctx.strokeStyle = 'rgba(156, 163, 175, 0.5)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, height / 2);
                ctx.lineTo(width, height / 2);
                ctx.stroke();
                return;
            }

            // Draw waveform following MDN documentation approach
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgb(59, 130, 246)'; // Blue color
            ctx.beginPath();

            const sliceWidth = width / waveformData.length;
            let x = 0;

            for (let i = 0; i < waveformData.length; i++) {
                // Convert from 0-255 range to -1 to 1 range as per MDN docs
                const v = waveformData[i] / 128.0;
                const y = v * (height / 2);

                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }

                x += sliceWidth;
            }

            // Finish the line in the middle right
            ctx.lineTo(width, height / 2);
            ctx.stroke();
        };

        const animate = () => {
            draw();
            if (isRecording) {
                animationFrameRef.current = requestAnimationFrame(animate);
            }
        };

        animate();

        return () => {
            if (animationFrameRef.current !== null) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }
        };
    }, [isRecording, waveformData]);

    return (
        <canvas
            ref={canvasRef}
            className={`rounded ${className}`}
            style={{
                background: 'transparent',
                width: '100%',
                height: '32px'
            }}
        />
    );
}
