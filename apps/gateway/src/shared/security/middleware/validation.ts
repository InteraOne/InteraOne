import { Request, Response, NextFunction } from "express";
import { ObjectSchema } from "joi";
import { sendError } from "@shared/core/response";

export const validateRequest = (
  schema: ObjectSchema,
  property: "body" | "query" | "params" = "body",
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req[property]);

    if (error) {
      const errorMessage = error.details.map((detail) => detail.message).join(", ");
      sendError(res, 400, "Validation error", errorMessage);
      return;
    }

    if (value !== undefined) {
      if (property === "body") {
        req.body = value;
      } else if (
        req[property] &&
        typeof req[property] === "object" &&
        typeof value === "object" &&
        value !== null
      ) {
        Object.assign(req[property], value);
      }
    }

    next();
  };
};
