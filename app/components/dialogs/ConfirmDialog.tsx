"use client";
import React from "react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ConfirmState = {
    open: boolean;
    title: string;
    description?: string;
    onConfirm?: () => void;
} | null;

export default function ConfirmDialog({ state, onClose }: { state: ConfirmState; onClose: () => void }) {
    return (
        <AlertDialog open={!!state?.open} onOpenChange={(open) => { if (!open) onClose(); }}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{state?.title}</AlertDialogTitle>
                    {state?.description && (
                        <AlertDialogDescription>
                            {state.description}
                        </AlertDialogDescription>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel onClick={onClose}>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={() => {
                            state?.onConfirm?.();
                            onClose();
                        }}
                    >
                        Confirm
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export type { ConfirmState };


