// Business error codes returned as `isError: true` tool results (KAN-57 section 4.7).

export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'LIST_NOT_FOUND'
  | 'ITEM_NOT_FOUND'
  | 'AMBIGUOUS_ITEM'
  | 'ITEM_ALREADY_PURCHASED'
  | 'NOTHING_TO_CHECK_OUT'
  | 'INVALID_NAME'
  | 'INVALID_QUANTITY'
  | 'UNKNOWN_CATEGORY'
  | 'INVALID_ARGUMENTS'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export class ToolError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'ToolError';
    this.code = code;
  }
}

/** Same message for "does not exist" and "not a member", so other households stay hidden. */
export const listNotFound = () => new ToolError('LIST_NOT_FOUND', 'List not found.');
export const itemNotFound = () => new ToolError('ITEM_NOT_FOUND', 'Item not found.');
