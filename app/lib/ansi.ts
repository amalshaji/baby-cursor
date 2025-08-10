// Utility to strip ANSI escape codes and common stray SGR fragments
// Also collapses repeated whitespace a bit to keep things readable
export function stripAnsi(input: string): string {
    if (!input) return '';
    // ESC or C1 control codes
    const escSeq = /[\u001B\u009B][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;
    // Stray SGR bracket codes that sometimes leak
    const bracketSGR = /\[[0-9;]*m/g;
    // Erase to end of line and carriage-return leftovers
    const eraseLine = /\u001B\[[0-9]*K/g; // CSI n K
    const carriage = /\r/g;

    return input
        .replace(escSeq, '')
        .replace(bracketSGR, '')
        .replace(eraseLine, '')
        .replace(carriage, '')
        .replace(/\s+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n');
}


