import path from 'node:path';

/**
 * A path inside the project folder. The folder is asked for indirectly on purpose:
 * when the bundler sees `path.join(process.cwd(), 'x')` it walks that folder at build
 * time, and it stops on the links inside .venv and on the live database in data/.
 */
export const fromRoot = (...parts: string[]): string => path.join(Reflect.apply(process.cwd, process, []) as string, ...parts);
