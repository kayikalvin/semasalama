'use strict';
const assert = require('assert');

// Unit tests for server logic (no DB/Redis — mock or skip integration)
describe('Server', function () {
  describe('Zod validation schemas', function () {
    const { z } = require('zod');
    const TestIngestSchema = z.object({
      text: z.string().min(1, 'Missing text'),
      sender: z.string().optional().default('unknown'),
      source: z.string().optional().default('TEST'),
    });

    it('should accept valid test ingest payload', function () {
      const result = TestIngestSchema.safeParse({ text: 'flood in nairobi' });
      assert.ok(result.success);
      assert.strictEqual(result.data.text, 'flood in nairobi');
      assert.strictEqual(result.data.sender, 'unknown');
    });

    it('should reject empty text', function () {
      const result = TestIngestSchema.safeParse({ text: '' });
      assert.ok(!result.success);
    });

    it('should reject missing text', function () {
      const result = TestIngestSchema.safeParse({});
      assert.ok(!result.success);
    });
  });

  describe('Report validation schema', function () {
    const { z } = require('zod');
    const ReportSchema = z.object({
      disaster_type: z.enum(['FLOOD', 'FIRE', 'MEDICAL', 'LANDSLIDE', 'STRUCTURE_COLLAPSE', 'OTHER']),
      description: z.string().min(10).max(2000),
      lat: z.number().min(-90).max(90).optional(),
      lon: z.number().min(-180).max(180).optional(),
    });

    it('should accept valid report', function () {
      const result = ReportSchema.safeParse({
        disaster_type: 'FLOOD',
        description: 'Heavy flooding in Mathare slums, houses submerged',
        lat: -1.2921,
        lon: 36.8219,
      });
      assert.ok(result.success);
    });

    it('should reject invalid disaster type', function () {
      const result = ReportSchema.safeParse({
        disaster_type: 'EARTHQUAKE',
        description: 'Something happened',
      });
      assert.ok(!result.success);
    });

    it('should reject short description', function () {
      const result = ReportSchema.safeParse({
        disaster_type: 'FIRE',
        description: 'Fire',
      });
      assert.ok(!result.success);
    });
  });

  describe('Utilities', function () {
    it('should have express-rate-limit installed', function () {
      const rateLimit = require('express-rate-limit');
      assert.strictEqual(typeof rateLimit, 'function');
    });

    it('should have zod installed', function () {
      const { z } = require('zod');
      assert.strictEqual(typeof z.object, 'function');
    });

    it('should have morgan installed', function () {
      const morgan = require('morgan');
      assert.strictEqual(typeof morgan, 'function');
    });
  });
});
