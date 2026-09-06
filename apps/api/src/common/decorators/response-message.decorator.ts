import { SetMetadata } from '@nestjs/common';

export const RESPONSE_MESSAGE_KEY = 'devlink:response-message';

/** Adds a human-readable `message` to the success envelope for one route. */
export const ResponseMessage = (message: string) => SetMetadata(RESPONSE_MESSAGE_KEY, message);
