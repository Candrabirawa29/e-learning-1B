-- Non-destructive addition of SYSTEM_ERROR to ActivityAction enum
ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'SYSTEM_ERROR';
