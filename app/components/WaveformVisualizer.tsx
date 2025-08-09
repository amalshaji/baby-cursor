"use client";

import React, { useRef, useEffect } from 'react';

interface WaveformVisualizerProps {
    audioLevel: number;
    isRecording: boolean;
    className?: string;
}

export default function WaveformVisualizer({
    audioLevel,
    isRecording,
    className = ""
}: WaveformVisualizerProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationFrameRef = useRef<number | null>(null);
    const waveDataRef = useRef<number[]>(new Array(50).fill(0));

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const draw = () => {
            const { width, height } = canvas;

            // Clear canvas
            ctx.clearRect(0, 0, width, height);

            if (!isRecording) {
                // Show static horizontal line when not recording
                ctx.strokeStyle = 'rgba(156, 163, 175, 0.5)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(0, height / 2);
                ctx.lineTo(width, height / 2);
                ctx.stroke();
                return;
            }

            // Update wave data
            waveDataRef.current.shift();
            waveDataRef.current.push(audioLevel);

            // Draw waveform
            const barWidth = width / waveDataRef.current.length;
            const centerY = height / 2;

            ctx.fillStyle = 'rgb(59, 130, 246)'; // Blue color

            waveDataRef.current.forEach((level, index) => {
                const barHeight = Math.max(2, level * height * 0.8);
                const x = index * barWidth;
                const y = centerY - barHeight / 2;

                // Create a pulsing effect
                const opacity = 0.3 + (level * 0.7);
                ctx.globalAlpha = opacity;

                ctx.fillRect(x, y, barWidth - 1, barHeight);
            });

            ctx.globalAlpha = 1;
        };

        const animate = () => {
            draw();
            animationFrameRef.current = requestAnimationFrame(animate);
        };

        animate();

        return () => {
            if (animationFrameRef.current !== null) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }
        };
    }, [audioLevel, isRecording]);

    return (
        <canvas
            ref={canvasRef}
            width={240}
            height={32}
            className={`rounded ${className}`}
            style={{
                background: 'transparent',
                width: '100%',
                height: '32px'
            }}
        />
    );
}
