# ASTRA: THE LIVING CHRONICLE
## GAME RULEBOOK v1.0 & TECHNICAL IMPLEMENTATION SPECIFICATION

**Project Codename:** ASTRA  
**Document Version:** 1.0  
**Document Status:** Development Baseline  
**Genre:** Original Fantasy Tabletop RPG  
**Platform:** Browser-based Multiplayer RPG  
**Game Architecture:** Hybrid Virtual Tabletop / Digital RPG  
**Game Master:** Human GM / AI GM / Hybrid GM  
**Ruleset:** Sandbox-based Modular Rules Engine

---

# PART I — GAME RULEBOOK v1.0

# 1. GAME FUNDAMENTALS

## 1.1 Game Philosophy

ASTRA is an original fantasy tabletop role-playing platform in which players create characters, explore fictional worlds, interact with NPCs, complete quests, and participate in tactical encounters.

The game is designed around five principles:

1. Player Freedom: Players can attempt actions beyond predefined choices.
2. Mechanical Consistency: All gameplay actions must be resolved through validated rules.
3. Creative Authority: Game Masters can create and modify their own worlds and rules.
4. Dynamic Storytelling: Player decisions affect campaign events and world states.
5. System Modularity: Individual mechanics can be modified without rebuilding the entire game.

ASTRA is not intended to replicate the exact rules of an existing tabletop RPG. Its mechanics and content constitute an independently designed system.

## 1.2 Gameplay Modes

ASTRA supports:

- Solo Adventure: One player with AI GM.
- Multiplayer Adventure: Multiple players with AI GM.
- Traditional Campaign: Human GM and human players.
- Hybrid Campaign: Human GM assisted by AI.
- Sandbox Campaign: A customizable environment with no predefined storyline.

## 1.3 Campaign Structure

A campaign consists of:

- Campaign Owner
- Game Master
- Players
- Characters
- World
- Ruleset
- Sessions
- Quests
- Locations
- NPCs
- Creatures
- Campaign Events

Each campaign maintains independent game state and progression.

# 2. CHARACTER SYSTEM

## 2.1 Character Identity

Each character contains:

- Character ID
- Name
- Portrait
- Race / Species
- Class
- Subclass
- Background
- Origin
- Biography
- Personality
- Level
- Experience
- Attributes
- Skills
- Equipment
- Inventory
- Conditions

## 2.2 Primary Attributes

ASTRA defines seven default attributes.

| Attribute | Abbreviation | Description |
|---|---|---|
| Strength | STR | Physical power |
| Agility | AGI | Reflexes, mobility, precision |
| Vitality | VIT | Physical endurance |
| Intelligence | INT | Knowledge and reasoning |
| Wisdom | WIS | Perception and intuition |
| Charisma | CHA | Social influence |
| Luck | LCK | Fortune and probability |

Default attribute range: 0–10.

Attributes are campaign-configurable.

## 2.3 Attribute Dice

ASTRA uses a mixed-dice system.

The default attribute rank determines the attribute die.

| Attribute Rank | Die |
|---|---|
| 0 | D4 |
| 1–2 | D6 |
| 3–4 | D8 |
| 5–6 | D10 |
| 7–8 | D12 |
| 9–10 | D12 + 1 |

Attribute ranks represent character capability rather than direct numerical bonuses.

## 2.4 Secondary Statistics

Default formulas:

**Health Points**

HP = 20 + (VIT × 5) + Level Bonus

**Mana Points**

MP = 10 + (INT × 3) + Level Bonus

**Stamina Points**

SP = 10 + 2 × (STR + VIT)

**Movement Speed**

Movement is determined by character base speed, equipment, conditions, and movement rules.

**Armor Rating**

Armor Rating is determined by armor, defensive skills, shields, and applicable modifiers.

The GM may customize these formulas.

## 2.5 Character Creation

Character creation follows these steps:

1. Select character name.
2. Select race.
3. Select class.
4. Select background.
5. Allocate starting attributes.
6. Select initial skills.
7. Select starting equipment.
8. Review derived statistics.
9. Confirm character creation.

The default starting attribute allocation is a campaign-defined point budget.

Race and class restrictions are optional rules rather than universal limitations.

# 3. MIXED DICE ENGINE

## 3.1 Dice Types

ASTRA supports:

- D4
- D6
- D8
- D10
- D12
- D20
- D100

Each dice type has a specific gameplay purpose.

| Dice | Primary Use |
|---|---|
| D4 | Minor effects and low-tier checks |
| D6 | Basic skills and simple effects |
| D8 | Intermediate skill checks |
| D10 | Advanced checks |
| D12 | Expert checks |
| D20 | Initiative, luck, special checks |
| D100 | Percentage checks and random tables |

## 3.2 Core Skill Check

The default skill check formula is:

**Total = Attribute Die + Skill Die + Modifiers**

The attribute die is determined by attribute rank.

The skill die is determined by skill proficiency.

Default skill proficiency:

| Skill Rank | Skill Die |
|---|---|
| Untrained | D4 |
| Novice | D6 |
| Adept | D8 |
| Expert | D10 |
| Master | D12 |

The resulting total is compared against a Difficulty Class (DC).

Example:

A Warrior attempts to break a reinforced door.

- Strength Die: D10
- Athletics Die: D8
- Situational Modifier: +2
- DC: 15

The player rolls both dice and adds the modifier.

If the total is 15 or greater, the action succeeds.

## 3.3 Difficulty Classes

| DC | Difficulty |
|---|---|
| 5 | Trivial |
| 10 | Easy |
| 15 | Moderate |
| 20 | Hard |
| 25 | Very Hard |
| 30 | Extreme |

These values are defaults, not fixed limits.

## 3.4 Success Degrees

| Result | Outcome |
|---|---|
| Total below DC - 10 | Critical Failure |
| Total below DC - 5 | Failure |
| Total below DC | Partial Failure |
| Total equal to or above DC | Success |
| Total at least DC + 5 | Great Success |
| Total at least DC + 10 | Critical Success |

Critical outcomes may trigger additional consequences, benefits, or narrative effects.

## 3.5 Natural Rolls

Natural 1 and Natural 20 are special triggers only for checks that explicitly use D20.

A natural result does not automatically override all other mechanics.

## 3.6 Advantage and Disadvantage

Advantage: Roll twice and keep the higher result.

Disadvantage: Roll twice and keep the lower result.

For multi-die checks, the campaign must define whether advantage applies to the entire check or one selected die.

Default: Advantage applies to the primary attribute die.

## 3.7 Dice Security

All authoritative rolls are generated on the server.

Every roll stores:

- Roll ID
- Campaign ID
- Character ID
- Dice Formula
- Individual Results
- Modifiers
- Total
- Result Classification
- Timestamp
- Visibility
- Ruleset Version

The client may display animations but cannot determine the authoritative outcome.

# 4. SKILL SYSTEM

## 4.1 Skill Categories

Physical:
- Athletics
- Acrobatics
- Endurance
- Stealth

Combat:
- Melee Weapon
- Ranged Weapon
- Defense
- Tactics

Knowledge:
- Arcana
- History
- Investigation
- Nature
- Medicine

Social:
- Persuasion
- Deception
- Intimidation
- Insight
- Performance

Survival:
- Tracking
- Survival
- Perception
- Navigation

Skills are associated with one primary attribute by default.

GM-created skills can define their own attribute association.

## 4.2 Skill Progression

Skills improve through usage, training, rewards, or campaign progression.

Skill rank is independent of character level.

A character can become an expert in one skill without mastering every other skill.

# 5. HYBRID PROGRESSION SYSTEM

## 5.1 Progression Philosophy

ASTRA combines level-based progression and skill-based advancement.

Level progression provides major character milestones.

Skill progression provides gradual specialization.

## 5.2 Character Levels

Default maximum level: 20.

Character progression includes:

- Experience Points
- Level Rewards
- Attribute Improvements
- Skill Points
- Class Abilities
- Specialization Unlocks

Example level progression:

| Level | Reward |
|---|---|
| 1 | Character creation |
| 2 | Skill advancement |
| 3 | Class ability |
| 4 | Attribute improvement |
| 5 | Specialization |
| 6–10 | Progressive abilities |
| 11–15 | Advanced abilities |
| 16–20 | Mastery abilities |

Exact rewards are determined by the campaign progression table.

## 5.3 Skill-Based Advancement

Skills improve independently through:

- Successful skill checks
- Training sessions
- Special quests
- Mentorship
- Skill-specific achievements

Usage-based progression must have diminishing returns to prevent repetitive farming.

## 5.4 Progression Balance

Level progression and skill progression must not create unlimited stacking.

Each campaign defines:

- Maximum skill rank.
- Attribute cap.
- Advancement frequency.
- XP requirements.
- Training requirements.
- Reward limits.

# 6. RACE AND CLASS SYSTEM

## 6.1 Default Races

Initial content:

- Human
- Elf
- Dwarf
- Drakonid
- Beastfolk
- Undead
- Construct

Each race defines:

- Base Traits
- Attribute Modifiers
- Passive Abilities
- Special Resistances
- Movement Characteristics

## 6.2 Default Classes

Initial content:

- Warrior
- Mage
- Rogue
- Cleric
- Ranger
- Bard

Each class defines:

- Class Identity
- Starting Equipment
- Skill Access
- Passive Abilities
- Active Abilities
- Progression Table
- Specializations

Race and class are separate data-driven systems.

# 7. COMBAT SYSTEM

## 7.1 Combat Overview

ASTRA uses turn-based tactical combat.

A combat encounter includes:

1. Encounter Initialization
2. Initiative Calculation
3. Turn Order Generation
4. Player Actions
5. Enemy Actions
6. Round Resolution
7. Encounter Completion

## 7.2 Initiative

Default formula:

Initiative = D20 + AGI Modifier

The server determines the final initiative order.

## 7.3 Action Economy

Default combat configuration:

- 2 Action Points per turn.
- One movement allowance.
- Reaction opportunities defined by abilities.
- Free interactions are campaign-configurable.

| Action | Default Cost |
|---|---|
| Basic Attack | 1 AP |
| Skill | 1–2 AP |
| Spell | 1–2 AP |
| Use Item | 1 AP |
| Dodge | 1 AP |
| Defend | 1 AP |
| Interact | 1 AP |

## 7.4 Movement

Movement supports:

- Grid-based movement.
- Free movement.
- Movement limits.
- Terrain modifiers.
- Obstacle detection.
- Line of Sight.
- Elevation.
- Area of Effect.

## 7.5 Damage

Default formula:

Damage = Weapon Dice + Applicable Modifier - Defense

Minimum damage and damage reduction rules are defined by the campaign ruleset.

Damage categories:

- Physical
- Slashing
- Piercing
- Bludgeoning
- Fire
- Ice
- Lightning
- Poison
- Holy
- Shadow
- Arcane

## 7.6 Status Effects

Initial status effects:

- Poisoned
- Burning
- Frozen
- Stunned
- Bleeding
- Weakened
- Silenced
- Blessed
- Cursed

Each status defines duration, stacking behavior, effect timing, and removal conditions.

## 7.7 Downed and Death

Default character death system:

- HP reaches zero: Downed.
- Character makes a death saving check at the configured timing.
- Successful checks accumulate stabilization progress.
- Failed checks accumulate death failures.
- Reaching the configured failure limit results in death.
- Healing can stabilize or revive a character depending on campaign rules.

Permadeath and resurrection are campaign settings.

# 8. MAGIC SYSTEM

## 8.1 Magic Schools

- Elemental
- Arcane
- Divine
- Necromancy
- Illusion
- Summoning
- Enchantment
- Transmutation

## 8.2 Spell Definition

Every spell must define:

- Spell ID
- Name
- Description
- Magic School
- Mana Cost
- Casting Time
- Range
- Duration
- Target Type
- Effect
- Damage Formula
- Scaling
- Requirements

## 8.3 Spell Resolution

Spell checks use the applicable attribute and skill dice.

The rules engine validates mana availability, range, requirements, target eligibility, and effects.

# 9. EQUIPMENT AND INVENTORY

## 9.1 Item Categories

- Weapons
- Armor
- Shields
- Accessories
- Consumables
- Materials
- Quest Items
- Magical Items
- Miscellaneous

## 9.2 Rarity

- Common
- Uncommon
- Rare
- Epic
- Legendary

## 9.3 Equipment Attributes

Every item defines:

- Item ID
- Name
- Category
- Rarity
- Weight
- Durability
- Requirements
- Base Statistics
- Special Effects

## 9.4 Crafting

Crafting uses recipes, materials, requirements, and optional skill checks.

# 10. WORLD SYSTEM

## 10.1 World Hierarchy

World
- Continents
- Regions
- Kingdoms
- Cities
- Villages
- Dungeons
- Wilderness
- Factions
- NPCs
- World Events

## 10.2 World State

The campaign world stores:

- Political State
- Faction Relationships
- Location Conditions
- Economy
- World Events
- Quest Consequences
- NPC States
- Time and Weather

World state changes must be recorded as authoritative campaign events.

# 11. QUEST SYSTEM

## 11.1 Quest Types

- Main Quest
- Side Quest
- Investigation
- Bounty
- Exploration
- Escort
- Diplomacy
- Survival

## 11.2 Quest Structure

Every quest contains:

- Quest ID
- Title
- Description
- Objectives
- Conditions
- Triggers
- Rewards
- Failure Conditions
- Consequences
- Completion State

## 11.3 Branching Narrative

Quest outcomes depend on player decisions, skill checks, world state, and GM decisions.

A completed quest must preserve its final outcome in campaign history.

# 12. MAP SYSTEM

ASTRA supports two map movement modes.

## 12.1 Grid-Based Mode

Features:

- Square Grid
- Optional Hex Grid
- Tile Coordinates
- Movement Range
- Grid Snapping
- Line of Sight
- Fog of War
- Terrain Effects

Movement validation is performed by the server.

## 12.2 Free Movement Mode

Features:

- Pixel Coordinates
- Drag and Drop Tokens
- Optional Movement Radius
- Free Placement
- Map Layers
- Drawing Tools

## 12.3 Map Visibility

- Public
- Hidden
- Explored
- GM Only

## 12.4 Map Editor

The GM can:

- Upload map images.
- Create maps.
- Configure grid.
- Add terrain.
- Place tokens.
- Draw obstacles.
- Create hidden areas.
- Save templates.

# 13. NPC AND CREATURE SYSTEM

NPCs define:

- Identity
- Personality
- Motivation
- Faction
- Relationship
- Dialogue
- Knowledge
- Schedule
- Location
- Current State

Creatures define:

- Species
- Statistics
- Attributes
- Skills
- Combat Abilities
- Behavior
- Rewards
- Loot

Creature behavior supports rule-based AI and optional generative AI assistance.

# 14. GAME MASTER SYSTEM

## 14.1 Human GM

Human GM controls:

- Campaign
- World
- NPCs
- Monsters
- Combat
- Quest
- Events
- Narrative
- Hidden Information

## 14.2 AI GM

AI GM handles:

- Narrative Description
- NPC Dialogue
- Encounter Suggestions
- Quest Generation
- Story Continuity
- Player Action Interpretation
- Worldbuilding Assistance

AI-generated actions must pass rules engine validation.

## 14.3 Hybrid GM

Human GM retains final authority.

AI may suggest content, prepare encounter descriptions, generate NPC responses, and summarize sessions.

Human GM can approve, reject, edit, or override AI proposals.

## 14.4 AI Information Boundaries

AI GM receives only the information permitted by its role.

Hidden GM information must never be included in player-facing context.

# 15. MULTIPLAYER SYSTEM

## 15.1 Campaign Roles

- Owner
- GM
- Co-GM
- Player
- Spectator

## 15.2 Multiplayer Features

- Campaign Lobby
- Invitation Code
- Room Permissions
- Realtime Chat
- Token Synchronization
- Dice Sharing
- Initiative Tracking
- Session Saving
- Reconnection
- Session History

# 16. CUSTOM SANDBOX RULESET

ASTRA uses a configurable ruleset architecture.

Every campaign starts from a baseline ruleset or a custom ruleset.

The GM may modify:

- Attributes
- Attribute Caps
- Dice Formulas
- Skill Checks
- Difficulty Classes
- Classes
- Races
- Combat Rules
- Action Economy
- Damage Types
- Status Effects
- Progression
- Death Rules
- Movement
- Magic
- Equipment
- Experience Rewards

## 16.1 Ruleset Validation

Every ruleset must pass schema validation.

Invalid formulas, missing references, unsupported operations, and circular dependencies must be rejected.

## 16.2 Ruleset Versioning

Every campaign stores a ruleset snapshot.

Updating a reusable ruleset template does not automatically modify existing campaign snapshots.

## 16.3 Ruleset Presets

- Astra Core
- Tactical Fantasy
- Narrative Adventure
- High Magic
- Low Fantasy
- Fully Custom

# 17. CAMPAIGN SAVE SYSTEM

Campaign state must persist:

- Characters
- Inventory
- Equipment
- World State
- Quest State
- NPC State
- Combat State
- Map State
- Ruleset Snapshot
- Session History
- GM Notes
- AI Summaries

Saving should support session checkpoints and recoverable campaign state.

---

# PART II — TECHNICAL IMPLEMENTATION SPECIFICATION

# 18. TECHNOLOGY STACK

## Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- Zustand
- Phaser 3
- Socket.IO Client
- TanStack Query
- Zod

## Backend

- Node.js
- NestJS
- TypeScript
- Socket.IO
- Prisma ORM
- PostgreSQL
- Redis

## AI Integration

- Provider-agnostic AI adapter
- Structured output validation
- Context management
- Tool execution authorization
- AI response logging

## Infrastructure

- Docker
- Docker Compose
- PostgreSQL
- Redis
- S3-compatible object storage
- Railway or VPS deployment

All dependencies must use compatible, maintained versions selected during initial project setup.

# 19. MONOREPO STRUCTURE

astra-rpg/
|
|-- apps/
|   |-- web/
|   |   |-- src/
|   |   |   |-- app/
|   |   |   |-- components/
|   |   |   |-- features/
|   |   |   |   |-- auth/
|   |   |   |   |-- character/
|   |   |   |   |-- campaign/
|   |   |   |   |-- tabletop/
|   |   |   |   |-- combat/
|   |   |   |   |-- inventory/
|   |   |   |   |-- world/
|   |   |   |   |-- gamemaster/
|   |   |   |   |-- ai/
|   |   |   |-- stores/
|   |   |   |-- services/
|   |   |   |-- hooks/
|   |   |   |-- routes/
|   |   |-- public/
|   |
|   |-- server/
|       |-- src/
|       |   |-- modules/
|       |   |   |-- auth/
|       |   |   |-- users/
|       |   |   |-- campaigns/
|       |   |   |-- characters/
|       |   |   |-- rules/
|       |   |   |-- dice/
|       |   |   |-- combat/
|       |   |   |-- inventory/
|       |   |   |-- maps/
|       |   |   |-- world/
|       |   |   |-- quests/
|       |   |   |-- multiplayer/
|       |   |   |-- gamemaster/
|       |   |   |-- ai/
|       |   |-- common/
|       |   |-- config/
|       |-- prisma/
|
|-- packages/
|   |-- shared-types/
|   |-- rules-core/
|   |-- dice-engine/
|   |-- content-schema/
|   |-- game-events/
|   |-- validators/
|
|-- docs/
|   |-- GDD.md
|   |-- GAME_RULEBOOK.md
|   |-- TECHNICAL_SPECIFICATION.md
|   |-- API_REFERENCE.md
|   |-- DATABASE_SCHEMA.md
|   |-- RULES_ENGINE.md
|   |-- AI_GM_ARCHITECTURE.md
|
|-- infrastructure/
|-- docker-compose.yml
|-- package.json
|-- pnpm-workspace.yaml
|-- README.md

# 20. BACKEND MODULE RESPONSIBILITIES

## Authentication Module

- Registration
- Login
- Logout
- Session Management
- Password Hashing
- Account Recovery

## Campaign Module

- Create Campaign
- Update Campaign
- Join Campaign
- Invite Members
- Role Permissions
- Campaign Settings
- Session Management

## Character Module

- Character Creation
- Attribute Allocation
- Race and Class
- Skill Management
- Level Progression
- Character Sheet

## Rules Module

- Ruleset Management
- Ruleset Validation
- Formula Evaluation
- Ruleset Versioning
- Campaign Overrides

## Dice Module

- Dice Formula Parsing
- Secure Random Generation
- Roll Resolution
- Advantage / Disadvantage
- Roll History

## Combat Module

- Encounter Initialization
- Initiative
- Turn Management
- Action Validation
- Movement Validation
- Damage Calculation
- Status Effects
- Death Resolution

## Inventory Module

- Item Management
- Equipment
- Consumables
- Crafting
- Loot

## World Module

- World Management
- Locations
- Factions
- NPCs
- World Events
- Time and Weather

## Quest Module

- Quest Management
- Objective Tracking
- Trigger Evaluation
- Branching Outcomes
- Rewards

## Multiplayer Module

- WebSocket Rooms
- Realtime Events
- Reconnection
- State Synchronization
- Presence

## AI Module

- AI Provider Management
- Prompt Assembly
- Context Retrieval
- Structured Responses
- Tool Authorization
- Memory Summaries
- Usage Limits

# 21. DATABASE SCHEMA

Primary entities:

## User Domain

- users
- user_profiles
- user_settings

## Character Domain

- characters
- character_attributes
- character_skills
- character_progression
- character_inventory
- character_equipment
- character_conditions

## Campaign Domain

- campaigns
- campaign_members
- campaign_sessions
- campaign_settings
- campaign_rulesets
- campaign_state
- campaign_events
- campaign_snapshots

## World Domain

- worlds
- continents
- regions
- locations
- factions
- npc_templates
- npc_instances
- creature_templates
- creature_instances
- world_events

## Content Domain

- race_templates
- class_templates
- skill_templates
- spell_templates
- item_templates
- monster_templates
- status_effect_templates

## Gameplay Domain

- combat_sessions
- combat_participants
- combat_turns
- dice_rolls
- quest_templates
- quest_instances
- quest_objectives
- game_event_logs

## Rules Domain

- rulesets
- ruleset_versions
- ruleset_definitions
- ruleset_overrides
- ruleset_validation_logs

## AI Domain

- ai_providers
- ai_interactions
- ai_memories
- ai_summaries
- ai_usage_logs

All persistent entities must have stable identifiers, timestamps, and appropriate ownership or campaign scope.

Use foreign keys and database constraints for referential integrity.

# 22. RULES ENGINE IMPLEMENTATION

The rules engine is the authoritative gameplay calculation layer.

It must be independent of:

- React
- Phaser
- Socket.IO
- AI providers
- UI components

The engine should expose deterministic interfaces.

Example interfaces:

resolveSkillCheck(input)
resolveDiceRoll(input)
calculateDamage(input)
resolveInitiative(input)
validateMovement(input)
resolveStatusEffects(input)
calculateProgression(input)
evaluateQuestTriggers(input)

The engine must return structured results.

Example:

{
  "success": true,
  "total": 19,
  "dc": 15,
  "outcome": "great_success",
  "details": {
    "attributeRoll": 10,
    "skillRoll": 7,
    "modifier": 2
  }
}

Random number generation must be injected through a secure server-side random source.

The same resolved inputs and random outcomes must produce the same calculations.

## 22.1 Formula Evaluator

Use a restricted expression parser.

Supported operations:

- Addition
- Subtraction
- Multiplication
- Division
- Parentheses
- Dice notation
- Approved attribute references
- Approved skill references
- Approved modifiers

Example:

2d6 + STR + weapon_bonus

Never use eval(), Function(), or arbitrary JavaScript execution for custom rules.

## 22.2 Ruleset Schema

A ruleset should contain:

- Metadata
- Version
- Attributes
- Dice Configuration
- Skill Configuration
- Character Progression
- Combat Configuration
- Damage Types
- Status Effects
- Magic Configuration
- Movement Rules
- Death Rules
- Formula Definitions

Every configuration must be schema-validated before publication.

# 23. DICE ENGINE TECHNICAL DESIGN

Dice notation parser must support:

- d4
- d6
- d8
- d10
- d12
- d20
- d100
- 2d6
- 3d8+2
- 2d10+STR

Dice operations must have configurable limits to prevent resource abuse.

Each roll should be processed as a server transaction when it affects campaign state.

# 24. COMBAT STATE MACHINE

Combat states:

- IDLE
- PREPARING
- INITIATIVE
- ACTIVE
- RESOLVING
- COMPLETED
- CANCELLED

Combat events:

- COMBAT_STARTED
- INITIATIVE_ROLLED
- TURN_STARTED
- ACTION_SUBMITTED
- ACTION_RESOLVED
- DAMAGE_APPLIED
- STATUS_APPLIED
- PARTICIPANT_DOWNED
- TURN_ENDED
- COMBAT_COMPLETED

Invalid state transitions must be rejected.

All state changes must be logged.

# 25. REALTIME EVENT CONTRACT

WebSocket event categories:

## Campaign

- campaign:joined
- campaign:updated
- campaign:member_joined
- campaign:member_left

## Tabletop

- tabletop:token_moved
- tabletop:token_updated
- tabletop:map_updated
- tabletop:fog_updated

## Dice

- dice:roll_requested
- dice:roll_resolved

## Combat

- combat:started
- combat:turn_started
- combat:action_submitted
- combat:action_resolved
- combat:ended

## Narrative

- narrative:message
- narrative:gm_announcement
- narrative:quest_updated

## System

- session:reconnected
- session:state_sync
- error:notification

All events must include campaign scope, actor identity, event ID, timestamp, and schema version where appropriate.

Clients cannot directly broadcast authoritative game state changes.

# 26. MAP ENGINE

Phaser is responsible for visual rendering.

The map domain stores:

- Map ID
- Campaign ID
- Image Asset
- Width
- Height
- Grid Configuration
- Movement Mode
- Layers
- Visibility
- Token Positions

Grid movement uses grid coordinates.

Free movement uses normalized or pixel coordinates.

The backend validates:

- Token ownership
- Movement permission
- Movement range
- Obstacles
- Visibility
- Current combat rules

The rendering layer must not be treated as the source of truth.

# 27. AI GAME MASTER ARCHITECTURE

## 27.1 AI Service Layers

- Provider Adapter
- Prompt Builder
- Campaign Context Manager
- Memory Manager
- Narrative Generator
- Tool Registry
- Response Validator
- Authorization Layer

## 27.2 AI Modes

Assistant Mode:

- GM asks AI for suggestions.
- AI generates options.
- GM reviews the result.
- Approved content can be applied.

Autonomous GM Mode:

- AI receives player input.
- AI interprets the intended action.
- AI proposes a structured resolution.
- Rules engine validates the action.
- Authorized state changes are committed.
- AI generates the narrative response.

Hybrid Mode:

- AI prepares narrative and mechanical suggestions.
- Human GM retains final approval.
- GM can override any proposal.

## 27.3 AI Structured Output

AI should return structured data rather than unrestricted executable instructions.

Example:

{
  "type": "narrative_action",
  "description": "The guard notices your movement.",
  "proposed_action": {
    "type": "skill_check",
    "attribute": "AGI",
    "skill": "Stealth",
    "dc": 15
  },
  "requires_gm_approval": true
}

The server validates every requested tool and checks authorization.

AI cannot directly execute database queries or modify arbitrary campaign state.

## 27.4 AI Memory

Memory should have separate scopes:

- Current Session
- Campaign Summary
- NPC Memory
- Character Relationships
- World History
- GM Private Notes

AI must retrieve only authorized information.

# 28. API DESIGN

Use REST for persistent CRUD operations and WebSocket for realtime events.

Base path:

/api/v1

Example endpoints:

## Authentication

POST /auth/register

POST /auth/login

POST /auth/logout

GET /auth/me

## Characters

GET /characters

POST /characters

GET /characters/:id

PATCH /characters/:id

DELETE /characters/:id

## Campaigns

GET /campaigns

POST /campaigns

GET /campaigns/:id

PATCH /campaigns/:id

POST /campaigns/:id/join

POST /campaigns/:id/invite

## Rulesets

GET /rulesets

POST /rulesets

GET /rulesets/:id

POST /rulesets/:id/validate

POST /rulesets/:id/publish

## Dice

POST /campaigns/:id/dice/roll

GET /campaigns/:id/dice/history

## Combat

POST /campaigns/:id/combat/start

GET /campaigns/:id/combat

POST /campaigns/:id/combat/action

POST /campaigns/:id/combat/end

## Maps

GET /campaigns/:id/maps

POST /campaigns/:id/maps

PATCH /campaigns/:id/maps/:mapId

## AI

POST /campaigns/:id/ai/assist

POST /campaigns/:id/ai/respond

POST /campaigns/:id/ai/summarize

All endpoints require appropriate authentication, authorization, input validation, and error handling.

# 29. SECURITY REQUIREMENTS

- Hash passwords using a modern password hashing algorithm.
- Use secure session handling.
- Enforce campaign-level authorization.
- Validate WebSocket membership.
- Keep API secrets server-side.
- Apply rate limiting.
- Sanitize uploaded files.
- Restrict AI tool execution.
- Protect GM-only information.
- Record administrative actions.
- Implement database backups.
- Use transactions for critical gameplay changes.

# 30. TESTING STRATEGY

## Unit Tests

- Dice Engine
- Formula Parser
- Rules Engine
- Damage Calculation
- Progression
- Status Effects
- Quest Conditions

## Integration Tests

- Authentication
- Campaign Membership
- Character Creation
- Combat Transactions
- Inventory Changes
- Ruleset Versioning
- AI Tool Authorization

## End-to-End Tests

- Create Campaign
- Join Campaign
- Create Character
- Start Session
- Move Token
- Roll Dice
- Complete Combat
- Save Campaign
- Restore Session

## Multiplayer Tests

- Concurrent Players
- Reconnection
- Duplicate Events
- Invalid Permissions
- Concurrent Actions
- State Recovery

# 31. DEVELOPMENT ROADMAP

Phase 1: Foundation
- Monorepo
- Authentication
- Database
- Dashboard
- Campaign CRUD
- Character Creation

Phase 2: Rules Core
- Attribute System
- Mixed Dice
- Skills
- Progression
- Ruleset Validation

Phase 3: Virtual Tabletop
- Phaser
- Map Rendering
- Grid
- Free Movement
- Tokens
- Fog of War

Phase 4: Combat
- Initiative
- Turn System
- Action Points
- Damage
- Status Effects
- Creature Behavior

Phase 5: Multiplayer
- Campaign Rooms
- Socket.IO
- Synchronization
- Chat
- Save and Recovery

Phase 6: World & Content
- World Builder
- NPC
- Quests
- Magic
- Items
- Creature Editor

Phase 7: Game Master
- Human GM Dashboard
- AI Assistant
- Autonomous AI GM
- Hybrid GM

Phase 8: Release
- Optimization
- Security
- Testing
- Balancing
- Documentation

# 32. MVP ACCEPTANCE CRITERIA

The first playable release is accepted when:

1. Users can register and log in.
2. A user can create a campaign.
3. Other users can join through an invitation.
4. Players can create characters.
5. Attributes and skills are calculated correctly.
6. Mixed dice rolls work server-side.
7. Campaign rulesets can be validated.
8. A map can be uploaded and displayed.
9. Both grid and free movement work.
10. Players can move tokens.
11. Human GM can create a combat encounter.
12. Combat turn order is synchronized.
13. Actions and damage are validated server-side.
14. Players see consistent campaign state.
15. Campaign progress persists after logout.
16. A saved campaign can be restored.

AI GM is not required for MVP acceptance.

# 33. NON-NEGOTIABLE DEVELOPMENT RULES

1. Never place authoritative gameplay calculations in frontend code.
2. Never use AI as the sole authority for dice, combat, or character statistics.
3. Never allow arbitrary code execution through custom rules.
4. Never expose hidden GM information to unauthorized clients.
5. Never silently overwrite campaign rulesets.
6. Never implement buttons without working actions.
7. Never mark a feature complete without testing it.
8. Every major module must have documented interfaces.
9. Every database migration must be version-controlled.
10. All game state changes must be validated and persisted.
11. Keep AI integration optional.
12. Preserve compatibility through versioned schemas.

---

# FINAL PROJECT DEFINITION

ASTRA is an original, modular, browser-based fantasy tabletop RPG platform.

Its defining systems are:

- Mixed Dice Resolution
- Hybrid Character Progression
- Grid and Free Movement
- Sandbox Ruleset Architecture
- Human and Autonomous AI Game Masters
- Realtime Multiplayer
- Custom World Building
- Campaign Persistence
- Community Content Expansion

The initial development objective is not to implement every possible feature.

The objective is to create a stable, playable, multiplayer tabletop RPG foundation that can grow into a complete world-building and campaign creation platform.

**End of Document — ASTRA GAME RULEBOOK & TECHNICAL SPECIFICATION v1.0**