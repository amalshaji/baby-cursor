"use client";

import { useCallback, useEffect, useRef } from 'react';
import { useSpeechRecording } from './useSpeechRecording';

interface KeyboardRecordingOptions {
    onTranscriptionComplete: (text: string) => void;
    disabled?: boolean;
    shortcutKey?: string;
    requireShift?: boolean;
}

export function useKeyboardRecording({
    onTranscriptionComplete,
    disabled = false,
    shortcutKey = ' ', // Space key
    requireShift = true
}: KeyboardRecordingOptions) {
    const {
        state,
        startRecording,
        stopRecording,
        cancelRecording,
        isSupported
    } = useSpeechRecording();

    const isRecordingRef = useRef(false);
    const isKeyDownRef = useRef(false);

    const handleKeyDown = useCallback(async (e: KeyboardEvent) => {
        // Don't trigger if disabled or not supported
        if (disabled || !isSupported) return;

        // Check for the correct key combination
        const isCorrectKey = e.key === shortcutKey;
        const hasShift = requireShift ? e.shiftKey : true;

        if (!isCorrectKey || !hasShift) return;

        // Prevent if already recording or key is already down (repeat events)
        if (isRecordingRef.current || isKeyDownRef.current) return;

        e.preventDefault();
        e.stopPropagation();

        // Unfocus any currently focused input elements
        const activeElement = document.activeElement as HTMLElement;
        if (activeElement && activeElement.blur) {
            activeElement.blur();
        }

        try {
            isKeyDownRef.current = true;
            isRecordingRef.current = true;
            await startRecording();
        } catch (error) {
            console.error('Failed to start recording:', error);
            isRecordingRef.current = false;
            isKeyDownRef.current = false;
        }
    }, [disabled, isSupported, shortcutKey, requireShift, startRecording]);

    const handleKeyUp = useCallback(async (e: KeyboardEvent) => {
        // Only handle key up if we started recording with this key
        if (!isRecordingRef.current || !isKeyDownRef.current) return;

        const isCorrectKey = e.key === shortcutKey;

        if (!isCorrectKey) return;

        e.preventDefault();
        e.stopPropagation();

        try {
            isKeyDownRef.current = false;
            const transcribedText = await stopRecording();

            if (transcribedText) {
                onTranscriptionComplete(transcribedText);
            }
        } catch (error) {
            console.error('Failed to stop recording:', error);
        } finally {
            isRecordingRef.current = false;
        }
    }, [shortcutKey, requireShift, stopRecording, onTranscriptionComplete]);

    // Handle window blur to prevent stuck recording
    const handleWindowBlur = useCallback(() => {
        if (isRecordingRef.current) {
            cancelRecording();
            isRecordingRef.current = false;
            isKeyDownRef.current = false;
        }
    }, [cancelRecording]);

    useEffect(() => {
        // Add global event listeners
        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('keyup', handleKeyUp);
        window.addEventListener('blur', handleWindowBlur);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('keyup', handleKeyUp);
            window.removeEventListener('blur', handleWindowBlur);
        };
    }, [handleKeyDown, handleKeyUp, handleWindowBlur]);

    // Clean up if component unmounts while recording
    useEffect(() => {
        return () => {
            if (isRecordingRef.current) {
                cancelRecording();
            }
        };
    }, [cancelRecording]);

    return {
        isKeyboardRecording: isRecordingRef.current && state.isRecording,
        speechState: state,
        keyboardShortcut: `${requireShift ? 'Shift + ' : ''}${shortcutKey === ' ' ? 'Space' : shortcutKey}`,
        isSupported
    };
}
