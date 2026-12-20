'use strict';
const {spawnSync}=require('node:child_process');
const env={...process.env,OPENAI_API_KEY:'preview-disabled',ASTROLOGY_API_TOKEN:'preview-disabled',META_ACCESS_TOKEN:'preview-disabled',INSTAGRAM_TRIGGER_SECRET:'preview-disabled',CRON_SECRET:'preview-disabled',INSTAGRAM_PREPARE_ON_BUILD:'false',INSTAGRAM_PUBLISH_APPROVED:'false',ID_ASTRAL_DUAL_ENABLED:'false'};
env.NODE_OPTIONS=((env.NODE_OPTIONS||'')+' --require=./scripts/preview-network-block.cjs').trim();
const r=spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{stdio:'inherit',env});process.exit(r.status??1);
