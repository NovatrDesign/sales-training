import { sql, type SQL } from "drizzle-orm";

/**
 * Point every record this batch's trainees have at the new copies of its items. Nothing is deleted:
 * records of items that left the program stay on the old version, where they no longer count.
 */
export function repointStatements(batchId: string, pairs: [string, string][]): SQL[] {
  if (!pairs.length) return [];
  const m = sql`(values ${sql.join(pairs.map(([a, b]) => sql`(${a}::uuid, ${b}::uuid)`), sql`, `)}) as m(old_id, new_id)`;
  const mine = sql`(select id from enrolments where batch_id = ${batchId}::uuid)`;
  const threads = sql`(select id from queries where enrolment_id in ${mine})`;
  const plans = sql`(select id from retraining_plans where enrolment_id in ${mine})`;
  return [
    sql`update activity_progress t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.enrolment_id in ${mine} and not exists (select 1 from activity_progress x where x.activity_id = m.new_id and x.enrolment_id = t.enrolment_id)`,
    sql`update attendance t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.enrolment_id in ${mine} and not exists (select 1 from attendance x where x.activity_id = m.new_id and x.enrolment_id = t.enrolment_id)`,
    sql`update submissions t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.enrolment_id in ${mine}`,
    sql`update assessment_attempts t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.enrolment_id in ${mine}`,
    sql`update queries t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.enrolment_id in ${mine}`,
    sql`update query_messages t set linked_activity_id = m.new_id from ${m} where t.linked_activity_id = m.old_id and t.query_id in ${threads}`,
    sql`update retraining_plans t set assessment_id = m.new_id from ${m} where t.assessment_id = m.old_id and t.enrolment_id in ${mine}`,
    sql`update retraining_items t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.plan_id in ${plans} and not exists (select 1 from retraining_items x where x.activity_id = m.new_id and x.plan_id = t.plan_id)`,
    sql`update session_questions t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.batch_id = ${batchId}::uuid`,
    sql`update assessment_access t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.batch_id = ${batchId}::uuid`,
    sql`update ratings t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.batch_id = ${batchId}::uuid and not exists (select 1 from ratings x where x.activity_id = m.new_id and x.user_id = t.user_id)`,
    sql`update video_notes t set activity_id = m.new_id from ${m} where t.activity_id = m.old_id and t.enrolment_id in ${mine}`,
  ];
}
