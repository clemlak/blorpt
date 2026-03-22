import * as ohm from 'ohm-js';

import type {
  Expression,
  FunctionDeclaration,
  GotoStatement,
  IdentifierExpression,
  LetStatement,
  NumberLiteral,
  Program,
  ReturnStatement,
  Statement,
  StorageDeclaration,
} from './ast';

const grammar = ohm.grammar(String.raw`
  Blorpt {
    Program = TopLevelItem+
    TopLevelItem = StorageDeclaration | FunctionDeclaration
    StorageDeclaration = "@storage" "let" ident "=" number ";"
    FunctionDeclaration = EntryModifier? "fn" ident FunctionBody
    EntryModifier = "@entry"
    FunctionBody = "{" Statement+ "}"
    Statement = LetStatement | ReturnStatement | GotoStatement
    LetStatement = "let" ident "=" Expression ";"
    ReturnStatement = "return" Expression ";"
    GotoStatement = "goto" ident ";"
    Expression = ident  -- identifier
               | number -- number
    ident = letter alnum*
    number = hexNumber | decimalNumber
    hexNumber = "0x" hexDigit+
    decimalNumber = digit+
  }
`);

const semantics = grammar.createSemantics().addOperation('ast', {
  Program(items) {
    const topLevelItems = items.children.map((item) => item.ast() as StorageDeclaration | FunctionDeclaration);

    return {
      type: 'Program',
      storageDeclarations: topLevelItems.filter(isStorageDeclaration),
      functions: topLevelItems.filter(isFunctionDeclaration),
    } satisfies Program;
  },
  TopLevelItem(item) {
    return item.ast();
  },
  StorageDeclaration(_storage, _let, ident, _equals, value, _semicolon) {
    return {
      type: 'StorageDeclaration',
      name: ident.sourceString,
      initialValue: value.ast() as number,
    } satisfies StorageDeclaration;
  },
  FunctionDeclaration(entryModifier, _fn, ident, body) {
    return {
      type: 'FunctionDeclaration',
      name: ident.sourceString,
      isEntry: entryModifier.children.length > 0,
      statements: body.ast() as Statement[],
    } satisfies FunctionDeclaration;
  },
  FunctionBody(_openBrace, statements, _closeBrace) {
    return statements.children.map((statement) => statement.ast() as Statement);
  },
  Statement(statement) {
    return statement.ast();
  },
  LetStatement(_let, ident, _equals, value, _semicolon) {
    return {
      type: 'LetStatement',
      name: ident.sourceString,
      value: value.ast() as Expression,
    } satisfies LetStatement;
  },
  ReturnStatement(_return, value, _semicolon) {
    return {
      type: 'ReturnStatement',
      value: value.ast() as Expression,
    } satisfies ReturnStatement;
  },
  GotoStatement(_goto, ident, _semicolon) {
    return {
      type: 'GotoStatement',
      target: ident.sourceString,
    } satisfies GotoStatement;
  },
  Expression_identifier(value) {
    return {
      type: 'IdentifierExpression',
      name: value.sourceString,
    } satisfies IdentifierExpression;
  },
  Expression_number(value) {
    return {
      type: 'NumberLiteral',
      value: value.ast() as number,
    } satisfies NumberLiteral;
  },
  number(value) {
    return value.ast();
  },
  hexNumber(_prefix, _digits) {
    return parseInt(this.sourceString, 16);
  },
  decimalNumber(_digits) {
    return parseInt(this.sourceString, 10);
  },
});

export function parseProgram(source: string): Program {
  const normalizedSource = normalizeSource(source);
  const matchResult = grammar.match(normalizedSource);

  if (!matchResult.succeeded()) {
    throw new Error(matchResult.message ?? 'Parse failed.');
  }

  return semantics(matchResult).ast() as Program;
}

function normalizeSource(source: string): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const normalizedLines: string[] = [];

  let index = 0;
  while (index < lines.length) {
    const rawLine = lines[index];
    const trimmedLine = rawLine.trim();

    if (trimmedLine === '' || isCommentLine(trimmedLine)) {
      index += 1;
      continue;
    }

    if (isFunctionHeader(trimmedLine)) {
      normalizedLines.push(`${trimmedLine} {`);
      index += 1;

      let sawStatement = false;

      while (index < lines.length) {
        const bodyLine = lines[index];
        const bodyTrimmedLine = bodyLine.trim();

        if (bodyTrimmedLine === '' || isCommentLine(bodyTrimmedLine)) {
          index += 1;
          continue;
        }

        if (!isIndented(bodyLine)) {
          break;
        }

        normalizedLines.push(`${bodyTrimmedLine};`);
        sawStatement = true;
        index += 1;
      }

      if (!sawStatement) {
        throw new Error(`Function header \`${trimmedLine}\` must be followed by at least one indented statement.`);
      }

      normalizedLines.push('}');
      continue;
    }

    normalizedLines.push(`${trimmedLine};`);
    index += 1;
  }

  return normalizedLines.join('\n');
}

function isCommentLine(line: string): boolean {
  return line.startsWith('#');
}

function isFunctionHeader(line: string): boolean {
  return /^(@entry\s+)?fn\s+[A-Za-z][A-Za-z0-9]*$/.test(line);
}

function isIndented(line: string): boolean {
  return /^\s+/.test(line);
}

function isStorageDeclaration(item: StorageDeclaration | FunctionDeclaration): item is StorageDeclaration {
  return item.type === 'StorageDeclaration';
}

function isFunctionDeclaration(item: StorageDeclaration | FunctionDeclaration): item is FunctionDeclaration {
  return item.type === 'FunctionDeclaration';
}
