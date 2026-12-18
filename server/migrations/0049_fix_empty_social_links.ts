/**
 * Replace empty social links (as inserted for the anonymous user), which TypeORM fails to parse as JSON
 */

import { Knex } from "knex";

exports.up = async (knex: Knex) => {
  await knex("user_details")
    .where("social_links", "")
    .update({ social_links: null });
};

exports.down = async () => {
  // Nothing to revert
};
