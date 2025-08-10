"use client";

import React from 'react';
import { Mic, MicOff, Square, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSpeechRecording } from '../hooks/useSpeechRecording';
import { useKeyboardRecording } from '../hooks/useKeyboardRecording';
import WaveformVisualizer from './WaveformVisualizer';

interface SpeechRecordingButtonProps {
    onTranscriptionComplete: (text: string) => void;
    disabled?: boolean;
    className?: string;
}

export default function SpeechRecordingButton({
    onTranscriptionComplete,
    disabled = false,
    className = ""
}: SpeechRecordingButtonProps) {
    const {
        state,
        startRecording,
        stopRecording,
        cancelRecording,
        isSupported
    } = useSpeechRecording();

    const {
        isKeyboardRecording,
        speechState: keyboardState,
        keyboardShortcut
    } = useKeyboardRecording({
        onTranscriptionComplete,
        disabled
    });

    const handleStartRecording = async () => {
        await startRecording();
    };

    const handleStopRecording = async () => {
        const transcribedText = await stopRecording();
        if (transcribedText) {
            onTranscriptionComplete(transcribedText);
        }
    };

    const handleCancelRecording = () => {
        cancelRecording();
    };

    const formatDuration = (seconds: number): string => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    // Combine states from both manual and keyboard recording
    const isRecording = state.isRecording || isKeyboardRecording;
    const isTranscribing = state.isTranscribing || keyboardState.isTranscribing;
    const currentState = isKeyboardRecording ? keyboardState : state;
    const error = state.error || keyboardState.error;

    if (!isSupported) {
        return (
            <Button
                variant="outline"
                size="sm"
                disabled
                className={className}
                title="Speech recording not supported in this browser"
            >
                <MicOff className="h-4 w-4" />
            </Button>
        );
    }

    if (isTranscribing) {
        return (
            <Button
                variant="outline"
                size="sm"
                disabled
                className={`flex items-center gap-1 text-xs ${className}`}
            >
                <LoaderCircle className="h-3 w-3 animate-spin" />
                <span>Transcribing...</span>
            </Button>
        );
    }

    if (isRecording) {
        return (
            <div className={`flex flex-col gap-2 ${className}`}>
                {/* Waveform visualization */}
                <div className="flex items-center gap-2 p-2 border rounded-md" style={{
                    backgroundColor: "var(--sidebar-message-bg)",
                    borderColor: "var(--sidebar-border)"
                }}>
                    <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                    <WaveformVisualizer
                        isRecording={isRecording}
                        waveformData={currentState.waveformData}
                        className="flex-1"
                    />
                    <span className="text-xs text-gray-500 min-w-[40px]">
                        {formatDuration(currentState.duration)}
                    </span>
                </div>

                {/* Control buttons */}
                <div className="flex items-center gap-2 justify-center">
                    <Button
                        onClick={handleStopRecording}
                        size="sm"
                        disabled={isKeyboardRecording}
                        className="flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white disabled:opacity-60 text-xs"
                    >
                        <Square className="h-3 w-3" />
                        <span>
                            {isKeyboardRecording
                                ? `Recording...`
                                : `Stop (${formatDuration(currentState.duration)})`
                            }
                        </span>
                    </Button>
                    {!isKeyboardRecording && (
                        <Button
                            onClick={handleCancelRecording}
                            variant="outline"
                            size="sm"
                            className="text-xs"
                        >
                            Cancel
                        </Button>
                    )}
                </div>

                {isKeyboardRecording && (
                    <div className="text-[10px] text-gray-400 text-center">
                        Hold {keyboardShortcut} to record
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className={`flex flex-col gap-1 ${className}`}>
            <Button
                onClick={handleStartRecording}
                variant="outline"
                size="sm"
                disabled={disabled}
                className="flex items-center gap-1 text-xs"
                title={`Click to record or hold ${keyboardShortcut}`}
            >
                <Mic className="h-3 w-3" />
                <span>Record</span>
                <span className="text-gray-400 text-[10px]">({keyboardShortcut})</span>
            </Button>

            {error && (
                <div className="text-xs text-red-600 max-w-[180px] break-words text-center">
                    {error}
                </div>
            )}
        </div>
    );
}
