"use client";

import { useState, useRef, useCallback, useEffect } from 'react';

interface SpeechRecordingState {
    isRecording: boolean;
    isTranscribing: boolean;
    audioLevel: number;
    duration: number;
    error: string | null;
}

interface SpeechRecordingHook {
    state: SpeechRecordingState;
    startRecording: () => Promise<void>;
    stopRecording: () => Promise<string | null>;
    cancelRecording: () => void;
    isSupported: boolean;
}

export function useSpeechRecording(): SpeechRecordingHook {
    const [state, setState] = useState<SpeechRecordingState>({
        isRecording: false,
        isTranscribing: false,
        audioLevel: 0,
        duration: 0,
        error: null,
    });

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const audioDataRef = useRef<Uint8Array | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const animationFrameRef = useRef<number | null>(null);
    const startTimeRef = useRef<number | null>(null);
    const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);

    const isSupported = typeof navigator !== 'undefined' &&
        'mediaDevices' in navigator &&
        'getUserMedia' in navigator.mediaDevices;

    const updateAudioLevel = useCallback(() => {
        if (!analyserRef.current || !audioDataRef.current) return;

        // @ts-expect-error - TypeScript strictness issue with Uint8Array buffer types
        analyserRef.current.getByteFrequencyData(audioDataRef.current);

        // Calculate average audio level
        let sum = 0;
        for (let i = 0; i < audioDataRef.current.length; i++) {
            sum += audioDataRef.current[i];
        }
        const average = sum / audioDataRef.current.length;
        const normalizedLevel = average / 255;

        setState(prev => ({ ...prev, audioLevel: normalizedLevel }));

        if (state.isRecording) {
            animationFrameRef.current = requestAnimationFrame(updateAudioLevel);
        }
    }, [state.isRecording]);

    const startRecording = useCallback(async () => {
        if (!isSupported) {
            setState(prev => ({ ...prev, error: 'Speech recording is not supported in this browser' }));
            return;
        }

        try {
            setState(prev => ({ ...prev, error: null }));

            // Request microphone access
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    sampleRate: 44100,
                }
            });

            streamRef.current = stream;
            chunksRef.current = [];

            // Set up audio context for waveform visualization
            const audioContext = new (window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)();
            audioContextRef.current = audioContext;

            const source = audioContext.createMediaStreamSource(stream);
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = 2048;
            analyser.smoothingTimeConstant = 0.8;

            source.connect(analyser);
            analyserRef.current = analyser;
            audioDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

            // Set up MediaRecorder
            const mediaRecorder = new MediaRecorder(stream, {
                mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg'
            });

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunksRef.current.push(event.data);
                }
            };

            mediaRecorderRef.current = mediaRecorder;

            // Start recording
            mediaRecorder.start(100); // Collect data every 100ms
            startTimeRef.current = Date.now();

            setState(prev => ({
                ...prev,
                isRecording: true,
                duration: 0,
                audioLevel: 0
            }));

            // Start audio level monitoring
            updateAudioLevel();

            // Start duration timer
            durationIntervalRef.current = setInterval(() => {
                if (startTimeRef.current) {
                    const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
                    setState(prev => ({ ...prev, duration: elapsed }));
                }
            }, 1000);

        } catch (error: unknown) {
            console.error('Error starting recording:', error);
            setState(prev => ({
                ...prev,
                error: error instanceof DOMException && error.name === 'NotAllowedError'
                    ? 'Microphone access denied. Please allow microphone access and try again.'
                    : 'Failed to start recording. Please check your microphone.'
            }));
        }
    }, [isSupported, updateAudioLevel]);

    const stopRecording = useCallback(async (): Promise<string | null> => {
        if (!mediaRecorderRef.current || !state.isRecording) {
            return null;
        }

        return new Promise((resolve) => {
            const mediaRecorder = mediaRecorderRef.current!;

            mediaRecorder.onstop = async () => {
                try {
                    setState(prev => ({ ...prev, isTranscribing: true }));

                    // Create audio blob from chunks
                    const audioBlob = new Blob(chunksRef.current, {
                        type: mediaRecorder.mimeType
                    });

                    // Send to transcription API
                    const formData = new FormData();
                    formData.append('audio', audioBlob, 'recording.webm');

                    const response = await fetch('/api/transcribe', {
                        method: 'POST',
                        body: formData,
                    });

                    if (!response.ok) {
                        const error = await response.json();
                        throw new Error(error.error || 'Failed to transcribe audio');
                    }

                    const result = await response.json();

                    // Reset transcribing state on success
                    setState(prev => ({
                        ...prev,
                        isTranscribing: false,
                        error: null
                    }));

                    resolve(result.text || null);

                } catch (error: unknown) {
                    console.error('Transcription error:', error);
                    setState(prev => ({
                        ...prev,
                        error: 'Failed to transcribe audio. Please try again.',
                        isTranscribing: false
                    }));
                    resolve(null);
                }
            };

            // Stop recording
            mediaRecorder.stop();

            // Clean up
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }

            if (audioContextRef.current) {
                audioContextRef.current.close();
                audioContextRef.current = null;
            }

            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }

            if (durationIntervalRef.current) {
                clearInterval(durationIntervalRef.current);
                durationIntervalRef.current = null;
            }

            setState(prev => ({
                ...prev,
                isRecording: false,
                audioLevel: 0
            }));
        });
    }, [state.isRecording]);

    const cancelRecording = useCallback(() => {
        if (mediaRecorderRef.current && state.isRecording) {
            mediaRecorderRef.current.stop();

            // Clean up without transcription
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }

            if (audioContextRef.current) {
                audioContextRef.current.close();
                audioContextRef.current = null;
            }

            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }

            if (durationIntervalRef.current) {
                clearInterval(durationIntervalRef.current);
                durationIntervalRef.current = null;
            }

            setState({
                isRecording: false,
                isTranscribing: false,
                audioLevel: 0,
                duration: 0,
                error: null,
            });
        }
    }, [state.isRecording]);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            cancelRecording();
        };
    }, [cancelRecording]);

    return {
        state,
        startRecording,
        stopRecording,
        cancelRecording,
        isSupported,
    };
}
