export type Program = {
  type: 'Program';
  storageDeclarations: StorageDeclaration[];
  functions: FunctionDeclaration[];
};

export type StorageDeclaration = {
  type: 'StorageDeclaration';
  name: string;
  initialValue: number;
};

export type FunctionDeclaration = {
  type: 'FunctionDeclaration';
  name: string;
  isEntry: boolean;
  statements: Statement[];
};

export type Statement = LetStatement | ReturnStatement | GotoStatement;

export type LetStatement = {
  type: 'LetStatement';
  name: string;
  value: Expression;
};

export type ReturnStatement = {
  type: 'ReturnStatement';
  value: Expression;
};

export type GotoStatement = {
  type: 'GotoStatement';
  target: string;
};

export type Expression = IdentifierExpression | NumberLiteral;

export type IdentifierExpression = {
  type: 'IdentifierExpression';
  name: string;
};

export type NumberLiteral = {
  type: 'NumberLiteral';
  value: number;
};
