#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8e1120ac4f84d464d78ede6d1f820bc401c580a235102e6a5f4514ad3a7f3978/contract';
import endContract from '../../snapshots/8e1120ac4f84d464d78ede6d1f820bc401c580a235102e6a5f4514ad3a7f3978/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createSchema({ schema: 'visitors_db' }),
      this.createTable({
        schema: 'visitors_db',
        table: 'blacklist',
        columns: [
          col('company_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_by', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reason', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('run', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'booklog',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('company_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_by', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('visitor_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'companies',
        columns: [
          col('allows_date_range', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('cards_enabled', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('location', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('page_url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('photo_url', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requires_approval', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'departments',
        columns: [
          col('company_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('location', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'profiles',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'user_departments',
        columns: [
          col('department_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['user_id', 'department_id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'users',
        columns: [
          col('company_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('password', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('profile_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('username', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'visitors_db',
        table: 'visitors',
        columns: [
          col('arrival_hour', 'time', { codecRef: { codecId: 'pg/time-string@1' } }),
          col('card_number', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('closed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('company_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('created_by', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('date', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('department_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('end_date', 'date', { codecRef: { codecId: 'pg/date-string@1' } }),
          col('exit_hour', 'time', { codecRef: { codecId: 'pg/time-string@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('isArrivalValidated', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('isExitValidated', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('isInside', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('is_active', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('lastnames', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('rejection_reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('reviewed_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('reviewed_by', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('run', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('start_hour', 'time', { notNull: true, codecRef: { codecId: 'pg/time-string@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDIENTE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('uses_card', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'blacklist',
        index: 'blacklist_company_id_idx_1303a718',
        columns: ['company_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'blacklist',
        index: 'blacklist_created_by_idx_e13bb8bf',
        columns: ['created_by'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'booklog',
        index: 'booklog_company_id_idx_1303a718',
        columns: ['company_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'booklog',
        index: 'booklog_created_by_idx_e13bb8bf',
        columns: ['created_by'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'booklog',
        index: 'booklog_visitor_id_idx_f711bdfd',
        columns: ['visitor_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'departments',
        index: 'departments_company_id_idx_1303a718',
        columns: ['company_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'user_departments',
        index: 'user_departments_department_id_idx_2efccaa0',
        columns: ['department_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'user_departments',
        index: 'user_departments_user_id_idx_6c952402',
        columns: ['user_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'users',
        index: 'users_company_id_idx_1303a718',
        columns: ['company_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'users',
        index: 'users_profile_id_idx_ff36b76a',
        columns: ['profile_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'visitors',
        index: 'visitors_company_id_idx_1303a718',
        columns: ['company_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'visitors',
        index: 'visitors_created_by_idx_e13bb8bf',
        columns: ['created_by'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'visitors',
        index: 'visitors_department_id_idx_2efccaa0',
        columns: ['department_id'],
      }),
      this.createIndex({
        schema: 'visitors_db',
        table: 'visitors',
        index: 'visitors_reviewed_by_idx_ef840284',
        columns: ['reviewed_by'],
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'blacklist',
        foreignKey: {
          name: 'blacklist_company_id_fkey',
          columns: ['company_id'],
          references: { schema: 'visitors_db', table: 'companies', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'blacklist',
        foreignKey: {
          name: 'blacklist_created_by_fkey',
          columns: ['created_by'],
          references: { schema: 'visitors_db', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'booklog',
        foreignKey: {
          name: 'booklog_created_by_fkey',
          columns: ['created_by'],
          references: { schema: 'visitors_db', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'booklog',
        foreignKey: {
          name: 'booklog_visitor_id_fkey',
          columns: ['visitor_id'],
          references: { schema: 'visitors_db', table: 'visitors', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'booklog',
        foreignKey: {
          name: 'booklog_company_id_fkey',
          columns: ['company_id'],
          references: { schema: 'visitors_db', table: 'companies', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'departments',
        foreignKey: {
          name: 'departments_company_id_fkey',
          columns: ['company_id'],
          references: { schema: 'visitors_db', table: 'companies', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'user_departments',
        foreignKey: {
          name: 'user_departments_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'visitors_db', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'user_departments',
        foreignKey: {
          name: 'user_departments_department_id_fkey',
          columns: ['department_id'],
          references: { schema: 'visitors_db', table: 'departments', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'users',
        foreignKey: {
          name: 'users_profile_id_fkey',
          columns: ['profile_id'],
          references: { schema: 'visitors_db', table: 'profiles', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'users',
        foreignKey: {
          name: 'users_company_id_fkey',
          columns: ['company_id'],
          references: { schema: 'visitors_db', table: 'companies', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'visitors',
        foreignKey: {
          name: 'visitors_department_id_fkey',
          columns: ['department_id'],
          references: { schema: 'visitors_db', table: 'departments', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'visitors',
        foreignKey: {
          name: 'visitors_company_id_fkey',
          columns: ['company_id'],
          references: { schema: 'visitors_db', table: 'companies', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'visitors',
        foreignKey: {
          name: 'visitors_created_by_fkey',
          columns: ['created_by'],
          references: { schema: 'visitors_db', table: 'users', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'visitors_db',
        table: 'visitors',
        foreignKey: {
          name: 'visitors_reviewed_by_fkey',
          columns: ['reviewed_by'],
          references: { schema: 'visitors_db', table: 'users', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
