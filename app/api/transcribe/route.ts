import Groq from "groq-sdk";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "edge";

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const audioFile = formData.get('audio') as File;

        if (!audioFile) {
            return NextResponse.json(
                { error: 'No audio file provided' },
                { status: 400 }
            );
        }

        // Create a File object that the Groq SDK can handle properly
        const arrayBuffer = await audioFile.arrayBuffer();
        const audioBlob = new File([arrayBuffer], audioFile.name || 'recording.webm', {
            type: audioFile.type || 'audio/webm'
        });

        const transcription = await groq.audio.transcriptions.create({
            file: audioBlob,
            model: "whisper-large-v3-turbo",
            response_format: "verbose_json",
            language: "en", // You can make this configurable
        });

        return NextResponse.json({
            text: transcription.text,
        });

    } catch (error: unknown) {
        console.error('Transcription error:', error);
        return NextResponse.json(
            { error: 'Failed to transcribe audio', details: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
