# Blorpt

## Introduction

Blorpt is a totally experimental (almost esoteric) programming language for the Ethereum Virtual Machine (EVM). It is designed as an experiment and is not intended for production use.

## Concepts

### Contracts

Each file is its own contract, there is no inheritance or import system.

### Comments

```
# This is a single line comment

# This is a multi-line comment
# that spans multiple lines
```

### Storage variables

Storage variables are declared at the top of the file using the keyword `@storage`, outside of any functions, they are stored in the contract's storage and can be accessed and modified by the contract's functions.

```
@storage let counter = 42
```

_Note: Storage variables cannot be immutable for the moment, but this may change in the future._

### Entry functions

Entry functions are similar to `external` or `public` functions in Solidity, they can be called from outside the contract and are the main way to interact with the contract. They are declared using the keyword `@entry`.

```
@entry fn fallback
  return 42
```

### Fallback entry

The `fallback` entry function is a special function that is called when no other entry function are matched (or defined). It is declared using the keyword `@entry fallback`.

```
@entry fn fallback
  return 42
```

### Regular functions

Regular functions are similar to `internal` or `private` functions in Solidity, they can only be called from within the contract and are used for internal logic. They are declared using the keyword `fn`.

```
fn foo
  return 42
```
