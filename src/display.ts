/**
 * Terminal output formatter using chalk and cli-table3.
 */

import chalk from 'chalk';
import Table, { HorizontalTableRow, CellValue } from 'cli-table3';
import { DecodedModule, MoveFunction, MoveStruct, MoveError } from './types.js';
import { formatAddress } from './utils.js';

/** Render a decoded module as a formatted terminal display */
export function renderModule(module: DecodedModule): string {
  const lines: string[] = [];

  // Header
  lines.push('');
  lines.push(chalk.bold.cyan('┌─────────────────────────────────────────────┐'));
  lines.push(chalk.bold.cyan('│            Move Module Explorer              │'));
  lines.push(chalk.bold.cyan('└─────────────────────────────────────────────┘'));
  lines.push('');

  // Module metadata
  lines.push(chalk.bold.cyan('Module:  ') + chalk.white(module.name));
  lines.push(chalk.bold.cyan('Address: ') + chalk.white(formatAddress(module.address)));
  lines.push(chalk.bold.cyan('Version: ') + chalk.white(String(module.version)));
  if (module.friends.length > 0) {
    lines.push(chalk.bold.cyan('Friends: ') + chalk.white(module.friends.join(', ')));
  }
  lines.push('');

  // ── Entry Functions ──
  const entryFns = module.functions.filter((f) => f.isEntry);
  if (entryFns.length > 0) {
    lines.push(chalk.bold.yellow('▼ Entry Functions'));
    lines.push('');
    for (const fn of entryFns) {
      lines.push(renderFunction(fn, 'entry'));
    }
    lines.push('');
  }

  // ── View Functions ──
  const viewFns = module.functions.filter((f) => f.isView);
  if (viewFns.length > 0) {
    lines.push(chalk.bold.magenta('▼ View Functions'));
    lines.push('');
    for (const fn of viewFns) {
      lines.push(renderFunction(fn, 'view'));
    }
    lines.push('');
  }

  // ── Public Functions ──
  const publicFns = module.functions.filter(
    (f) => !f.isEntry && !f.isView && f.visibility === 'public'
  );
  if (publicFns.length > 0) {
    lines.push(chalk.bold.blue('▼ Public Functions'));
    lines.push('');
    for (const fn of publicFns) {
      lines.push(renderFunction(fn, 'public'));
    }
    lines.push('');
  }

  // ── Structs ──
  if (module.structs.length > 0) {
    lines.push(chalk.bold.green('▼ Structs'));
    lines.push('');
    for (const st of module.structs) {
      lines.push(renderStruct(st));
    }
    lines.push('');
  }

  // ── Errors ──
  if (module.errors.length > 0) {
    lines.push(chalk.bold.red('▼ Errors'));
    lines.push('');
    const errTable = new Table({
      head: [
        chalk.bold.red('Code'),
        chalk.bold.red('Name'),
        chalk.bold.red('Message'),
      ],
      style: { head: [], border: ['red'] },
    });
    for (const err of module.errors) {
      errTable.push([
        String(err.code),
        err.name,
        err.message,
      ] as HorizontalTableRow);
    }
    lines.push(errTable.toString());
    lines.push('');
  }

  return lines.join('\n');
}

/** Render a single function */
function renderFunction(fn: MoveFunction, kind: 'entry' | 'view' | 'public'): string {
  const label = kind === 'entry' ? '[entry]' : kind === 'view' ? '[view]' : '[public]';
  const colorFn = kind === 'entry' ? chalk.yellow : kind === 'view' ? chalk.magenta : chalk.blue;

  const generics =
    fn.genericTypeParams.length > 0
      ? `<${fn.genericTypeParams.map((g) => g || '?' ).join(', ')}>`
      : '';

  const paramsStr = fn.params
    .map((p, i) => {
      const label = p.name ? `${p.name}: ` : `arg${i}: `;
      return `${label}${chalk.italic(p.type)}`;
    })
    .join(', ');

  const returnStr =
    fn.returnTypes.length > 0
      ? chalk.cyan(` → ${fn.returnTypes.join(', ')}`)
      : '';

  return `  ${colorFn(label)} ${colorFn.bold(fn.name)}${generics}(${paramsStr})${returnStr}`;
}

/** Render a single struct */
function renderStruct(st: MoveStruct): string {
  const lines: string[] = [];

  const tags: string[] = [];
  if (st.isResource) tags.push('resource');
  if (st.isEvent) tags.push('event');
  const tagStr = tags.length > 0 ? ` ${chalk.gray(`[${tags.join(', ')}]`)}` : '';

  const abilitiesStr =
    st.abilities.length > 0 ? ` ${chalk.gray(`has ${st.abilities.join(', ')}`)}` : '';

  const generics =
    st.genericTypeParams.length > 0
      ? `<${st.genericTypeParams.map((g) => g || '?' ).join(', ')}>`
      : '';

  lines.push(`  ${chalk.green.bold(st.name)}${generics}${tagStr}${abilitiesStr}`);

  if (st.fields.length > 0) {
    const fieldTable = new Table({
      head: [
        chalk.bold.green('Field'),
        chalk.bold.green('Type'),
      ],
      style: { head: [], border: ['green'] },
      colWidths: [28, 50],
    });
    for (const field of st.fields) {
      fieldTable.push([field.name, chalk.italic(field.type)] as HorizontalTableRow);
    }
    // Indent the table
    const tableStr = fieldTable.toString();
    const indented = tableStr
      .split('\n')
      .map((line) => `  ${line}`)
      .join('\n');
    lines.push(indented);
  }

  return lines.join('\n');
}

/** Render a list of module names */
export function renderModuleList(
  address: string,
  modules: Array<{ name: string }>
): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.cyan(`Modules at ${formatAddress(address)}:`));
  lines.push('');
  if (modules.length === 0) {
    lines.push(chalk.gray('  (no modules found)'));
  } else {
    const tbl = new Table({
      head: [chalk.bold.cyan('#'), chalk.bold.cyan('Module Name')],
      style: { head: [], border: ['cyan'] },
    });
    modules.forEach((m, i) => {
      tbl.push([String(i + 1), m.name] as HorizontalTableRow);
    });
    lines.push(tbl.toString());
  }
  lines.push('');
  return lines.join('\n');
}

/** Render view function results */
export function renderViewResult(
  functionName: string,
  result: unknown[]
): string {
  const lines: string[] = [];
  lines.push('');
  lines.push(chalk.bold.magenta(`View function: ${functionName}`));
  lines.push('');
  const tbl = new Table({
    head: [chalk.bold.magenta('#'), chalk.bold.magenta('Value')],
    style: { head: [], border: ['magenta'] },
  });
  result.forEach((val, i) => {
    tbl.push([String(i), JSON.stringify(val, null, 2)] as HorizontalTableRow);
  });
  lines.push(tbl.toString());
  lines.push('');
  return lines.join('\n');
}

/** Render an error message in a clear format */
export function renderError(message: string): string {
  return `\n${chalk.bold.red('✖ Error:')} ${message}\n`;
}
