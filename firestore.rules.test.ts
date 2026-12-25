import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EMAIL_PATTERN,
  USERNAME_PATTERN,
} from './src/lib/validation';

const rulesText = fs.readFileSync('./firestore.rules', 'utf8');

test('firestore.rules enforces default deny and rules_version 2', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(
    rulesText,
    /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/
  );
});

test('firestore.rules protects all blueprint collections with strict gates', () => {
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /match \/usernames\/\{username\}/);
  assert.match(rulesText, /match \/weekly_leaderboard\/\{entryId\}/);
  assert.match(rulesText, /match \/redeem_codes\/\{code\}/);
  assert.match(rulesText, /match \/referral_codes\/\{code\}/);
  assert.match(rulesText, /match \/referrals\/\{referredId\}/);
  assert.match(rulesText, /match \/tickets\/\{ticketId\}/);
  assert.match(rulesText, /match \/partner_applications\/\{applicationId\}/);
  assert.match(rulesText, /match \/orders\/\{orderId\}/);
  assert.match(rulesText, /match \/refund_checks\/\{checkId\}/);
  assert.match(rulesText, /match \/account_deletion_requests\/\{userId\}/);
  assert.match(rulesText, /match \/card_bases\/\{baseId\}/);
  assert.match(rulesText, /match \/card_inventory\/\{cardId\}/);
  assert.match(rulesText, /match \/admins\/\{userId\}/);
  assert.match(rulesText, /match \/wallets\/\{userId\}/);
  assert.match(rulesText, /match \/deposits\/\{depositId\}/);
  assert.match(rulesText, /function isAdmin\(\)/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /match \/messages\/\{messageId\}/);
  assert.match(
    rulesText,
    /request\.auth\.token\.firebase\.sign_in_provider != 'anonymous'/
  );
  assert.match(rulesText, /hasOnly\(\['ownerId', 'username', 'createdAt', 'updatedAt'\]\)/);
  assert.match(rulesText, /hasOnly\(\['ownerId', 'email', 'twoFactorEnabled', 'updatedAt'\]\)/);
  assert.match(rulesText, /hasOnly\(\['ownerId', 'createdAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['username', 'updatedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['email', 'twoFactorEnabled', 'updatedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['redeemedBy', 'redeemedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['messageCount', 'updatedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['status', 'closedAt', 'updatedAt'\]\)/);
  assert.match(rulesText, /incoming\(\)\.status == 'pending'/);
  assert.match(rulesText, /resource\.data\.referrerId == request\.auth\.uid/);
  assert.match(rulesText, /existsAfter\(/);
  assert.match(rulesText, /getAfter\(/);
  assert.match(rulesText, /allow list: if false;/);
  assert.match(rulesText, /allow create, update, delete: if false;/);
});

test('blueprint regex patterns match client validation constants', () => {
  const blueprint = JSON.parse(
    fs.readFileSync('./firebase-blueprint.json', 'utf8')
  ) as {
    entities: {
      UserProfile: { properties: { username: { pattern: string } } };
      UserPrivateInfo: { properties: { email: { pattern: string } } };
    };
  };

  assert.equal(
    blueprint.entities.UserProfile.properties.username.pattern,
    USERNAME_PATTERN.source
  );
  assert.equal(
    blueprint.entities.UserPrivateInfo.properties.email.pattern,
    EMAIL_PATTERN.source
  );
});
