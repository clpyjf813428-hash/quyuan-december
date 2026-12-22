// ============================================================================
// 《曲园 · 闭馆铃》v1.2.2 — 曲师大校徽「击退 100」专属 VScript
// QFNU Crest (qfnu_crest) Knockback 100 Physics & Shockwave Controller
//   - Special Infected & Tank (CTerrorPlayer): native high-velocity launch
//   - Common Infected & Witch (NextBot): smooth trace-safe ballistic flight
//     with wall/ground slam impact (bypasses NextBot ground velocity clamping)
//   - Root-pinned ::CBCrestKB + self-healing EnsureRegistered() survives
//     ScriptMode_Init / ClearGameEventCallbacks on map load & round restarts
//   - NEVER flings survivor teammates
// ============================================================================

if (!("CBCrestKB_Seq" in getroottable()))
    ::CBCrestKB_Seq <- 0;

::CBCrestKB_Seq++;

::CBCrestKB <- {
    seq = ::CBCrestKB_Seq,
    host = self,
    pending = [],
    ballistic = [],
    lastWave = {},
    nextRegCheck = 0.0,

    // Knockback 100 tuning (Source units/s; sv_maxvelocity = 3500)
    SI_HORIZ       = 2750.0,
    SI_UP          = 820.0,
    TANK_HORIZ     = 2250.0,
    TANK_UP        = 560.0,
    INF_HORIZ      = 1650.0,
    INF_UP         = 620.0,
    PROP_HORIZ     = 1250.0,
    PROP_UP        = 460.0,
    CONE_RADIUS    = 240.0,
    CONE_DOT       = 0.10,
    WAVE_COOLDOWN  = 0.16,
    MAX_BALLISTIC  = 20,

    EnsureRegistered = function()
    {
        local rt = getroottable();
        local found = false;
        try
        {
            if (("GameEventCallbacks" in rt) && rt.GameEventCallbacks != null &&
                ("player_hurt" in rt.GameEventCallbacks) && rt.GameEventCallbacks["player_hurt"] != null)
            {
                foreach (cb in rt.GameEventCallbacks["player_hurt"])
                {
                    if (cb == this)
                    {
                        found = true;
                        break;
                    }
                    try
                    {
                        if (typeof cb == "weakref" && cb.ref() == this)
                        {
                            found = true;
                            break;
                        }
                    }
                    catch (e2) {}
                }
            }
        }
        catch (e) {}

        if (!found)
        {
            __CollectEventCallbacks(this, "OnGameEvent_", "GameEventCallbacks", RegisterScriptGameEventListener);
            printl("[CBCREST_KB] Registered GameEventCallbacks (seq=" + this.seq + " t=" + format("%.2f", Time()) + ")");
        }
    },

    IsCrestWeapon = function(attacker)
    {
        if (attacker == null || !attacker.IsValid())
            return false;
        if (!("IsSurvivor" in attacker) || !attacker.IsSurvivor())
            return false;
        local wep = attacker.GetActiveWeapon();
        if (wep == null || !wep.IsValid())
            return false;
        if (wep.GetClassname() != "weapon_melee")
            return false;
        try
        {
            local sname = NetProps.GetPropString(wep, "m_strMapSetScriptName");
            if (sname != null && sname.tolower() == "qfnu_crest")
                return true;
        }
        catch (e) {}
        try
        {
            local mname = wep.GetModelName();
            if (mname != null && mname.tolower().find("qfnu_crest") != null)
                return true;
        }
        catch (e) {}
        return false;
    },

    CalcDir = function(attacker, victim)
    {
        local fwd = attacker.EyeAngles().Forward();
        fwd.z = 0.0;
        local flen = fwd.Length();
        if (flen > 0.01)
            fwd = fwd * (1.0 / flen);
        else
            fwd = Vector(1.0, 0.0, 0.0);

        local delta = victim.GetOrigin() - attacker.GetOrigin();
        delta.z = 0.0;
        local dlen = delta.Length();
        if (dlen > 1.0)
        {
            delta = delta * (1.0 / dlen);
            fwd = fwd * 0.72 + delta * 0.28;
            local blen = fwd.Length();
            if (blen > 0.01)
                fwd = fwd * (1.0 / blen);
        }
        return fwd;
    },

    SafeLift = function(ent, wantLift)
    {
        local orig = ent.GetOrigin();
        local lift = wantLift;
        try
        {
            local tr = {
                start = orig + Vector(0, 0, 52),
                end = orig + Vector(0, 0, 52 + wantLift + 16),
                ignore = ent,
                mask = 16395
            };
            TraceLine(tr);
            if (tr.hit)
                lift = 2.0;
        }
        catch (e) {}
        ent.SetOrigin(orig + Vector(0, 0, lift));
    },

    DetachGround = function(ent)
    {
        try { NetProps.SetPropEntity(ent, "m_hGroundEntity", null); } catch (e) {}
        try
        {
            local f = NetProps.GetPropInt(ent, "m_fFlags");
            NetProps.SetPropInt(ent, "m_fFlags", f & ~1);
        }
        catch (e) {}
    },

    QueueBallistic = function(ent, vel, attacker)
    {
        if (ent == null || !ent.IsValid())
            return;
        if (("IsSurvivor" in ent) && ent.IsSurvivor())
            return;

        // Replace existing flight entry for this entity if already airborne
        foreach (b in this.ballistic)
        {
            if (b.ent == ent)
            {
                b.vel = vel;
                b.lastT = Time();
                b.elapsed = 0.0;
                return;
            }
        }
        if (this.ballistic.len() >= this.MAX_BALLISTIC)
            return;

        this.DetachGround(ent);
        this.SafeLift(ent, 18.0);
        try { ent.SetVelocity(vel); } catch (e) {}

        local now = Time();
        this.ballistic.append({
            ent = ent,
            cls = ent.GetClassname(),
            attacker = attacker,
            vel = vel,
            lastT = now,
            elapsed = 0.0
        });
    },

    ApplyPlayerLaunch = function(ent, vel)
    {
        if (ent == null || !ent.IsValid())
            return;
        if (("IsSurvivor" in ent) && ent.IsSurvivor())
            return;

        this.DetachGround(ent);
        this.SafeLift(ent, 16.0);
        ent.SetVelocity(vel);

        this.pending.append({
            ent = ent,
            vel = vel,
            t = Time() + 0.035
        });
    },

    LaunchShockwave = function(attacker, primaryEnt)
    {
        local aid = attacker.GetEntityIndex();
        local now = Time();
        if ((aid in this.lastWave) && (now - this.lastWave[aid]) < this.WAVE_COOLDOWN)
            return;
        this.lastWave[aid] <- now;

        local aPos = attacker.GetOrigin();
        local eyeFwd = attacker.EyeAngles().Forward();
        eyeFwd.z = 0.0;
        local fl = eyeFwd.Length();
        if (fl > 0.01) eyeFwd = eyeFwd * (1.0 / fl);
        else eyeFwd = Vector(1, 0, 0);

        local hitCount = 0;
        local ent = null;
        while ((ent = Entities.FindInSphere(ent, aPos + eyeFwd * 76.0, this.CONE_RADIUS)) != null)
        {
            if (!ent.IsValid() || ent == attacker || ent == primaryEnt)
                continue;
            local cls = ent.GetClassname();
            if (cls != "infected" && cls != "witch" && cls != "player" &&
                cls != "prop_physics" && cls != "prop_physics_multiplayer" && cls != "prop_physics_override")
                continue;
            if (cls == "player")
            {
                if (("IsSurvivor" in ent) && ent.IsSurvivor())
                    continue;
                if (ent.GetHealth() <= 0)
                    continue;
            }
            else if (cls == "infected" || cls == "witch")
            {
                if (ent.GetHealth() <= 0)
                    continue;
            }

            local toEnt = ent.GetOrigin() - aPos;
            toEnt.z = 0.0;
            local dist = toEnt.Length();
            if (dist > 10.0)
            {
                local dirN = toEnt * (1.0 / dist);
                if (eyeFwd.Dot(dirN) < this.CONE_DOT)
                    continue;
            }

            local dir = this.CalcDir(attacker, ent);
            if (cls == "player")
            {
                local isTank = false;
                try { isTank = (ent.GetZombieType() == 8); } catch (e) {}
                local vel = isTank
                    ? (dir * this.TANK_HORIZ + Vector(0, 0, this.TANK_UP))
                    : (dir * this.SI_HORIZ + Vector(0, 0, this.SI_UP));
                this.ApplyPlayerLaunch(ent, vel);
                hitCount++;
            }
            else if (cls == "infected" || cls == "witch")
            {
                local vel = dir * this.INF_HORIZ + Vector(0, 0, this.INF_UP);
                this.QueueBallistic(ent, vel, attacker);
                hitCount++;
            }
            else
            {
                try { ent.ApplyAbsVelocityImpulse(dir * this.PROP_HORIZ + Vector(0, 0, this.PROP_UP)); } catch (e) {}
            }
        }
        if (hitCount > 0)
            printl("[CBCREST_KB] shockwave launched=" + hitCount);
    },

    StepBallistic = function(now)
    {
        if (this.ballistic.len() == 0)
            return;

        local aliveList = [];
        foreach (item in this.ballistic)
        {
            local ent = item.ent;
            if (ent == null || !ent.IsValid())
                continue;
            try
            {
                if (ent.GetHealth() <= 0)
                    continue;

                local dt = now - item.lastT;
                if (dt <= 0.001)
                {
                    aliveList.append(item);
                    continue;
                }
                if (dt > 0.08) dt = 0.08;
                item.lastT = now;
                item.elapsed += dt;

                if (item.elapsed > 1.75)
                    continue;

                local pos = ent.GetOrigin();
                local vel = item.vel;
                // True gravity + gentle aerodynamic drag
                vel.z -= 820.0 * dt;
                local drag = 1.0 - 0.50 * dt;
                if (drag < 0.7) drag = 0.7;
                vel.x *= drag;
                vel.y *= drag;

                local nextPos = pos + vel * dt;

                // Body trace against solid world geometry (mask=16395)
                local trBody = {
                    start = pos + Vector(0, 0, 36),
                    end = nextPos + Vector(0, 0, 36),
                    ignore = ent,
                    mask = 16395
                };
                TraceLine(trBody);

                // Ground trace when descending
                local hitGround = false;
                local landPos = null;
                if (!trBody.hit && vel.z < 0.0)
                {
                    local trFoot = {
                        start = pos + Vector(0, 0, 18),
                        end = nextPos + Vector(0, 0, 2),
                        ignore = ent,
                        mask = 16395
                    };
                    TraceLine(trFoot);
                    if (trFoot.hit)
                    {
                        hitGround = true;
                        landPos = trFoot.pos + Vector(0, 0, 2);
                    }
                }

                if (trBody.hit || hitGround)
                {
                    if (hitGround && landPos != null)
                    {
                        ent.SetOrigin(landPos);
                    }
                    else if (trBody.fraction > 0.12)
                    {
                        local safeFrac = trBody.fraction - 0.10;
                        local safePos = pos + (nextPos - pos) * safeFrac;
                        ent.SetOrigin(safePos);
                    }
                    ent.SetVelocity(Vector(0, 0, 0));

                    // Wall/floor impact splat on launched commons!
                    if (item.cls == "infected" && item.elapsed > 0.10)
                    {
                        local att = (item.attacker != null && item.attacker.IsValid()) ? item.attacker : null;
                        try { ent.TakeDamage(150.0, 128, att); } catch (e2) {}
                    }
                    continue;
                }

                this.DetachGround(ent);
                ent.SetOrigin(nextPos);
                ent.SetVelocity(vel);
                item.vel = vel;
                aliveList.append(item);
            }
            catch (e) {}
        }
        this.ballistic = aliveList;
    },

    Think = function()
    {
        if (this.seq != ::CBCrestKB_Seq)
            return null;

        local now = Time();
        if (now >= this.nextRegCheck)
        {
            this.EnsureRegistered();
            this.nextRegCheck = now + 0.5;
        }

        // Step ballistic NextBot flights (commons & Witches)
        this.StepBallistic(now);

        // Reinforce next-tick CTerrorPlayer launches if engine damped them on hit tick
        if (this.pending.len() > 0)
        {
            local nextList = [];
            foreach (item in this.pending)
            {
                if (now < item.t)
                {
                    nextList.append(item);
                    continue;
                }
                local ent = item.ent;
                if (ent == null || !ent.IsValid())
                    continue;
                try
                {
                    if (ent.GetHealth() <= 0)
                        continue;
                    if (ent.GetVelocity().Length() < 950.0)
                    {
                        this.DetachGround(ent);
                        this.SafeLift(ent, 10.0);
                        ent.SetVelocity(item.vel);
                    }
                }
                catch (e) {}
            }
            this.pending = nextList;
        }

        return (this.ballistic.len() > 0 || this.pending.len() > 0) ? 0.025 : 0.08;
    },

    OnGameEvent_player_hurt = function(params)
    {
        if (this.seq != ::CBCrestKB_Seq) return;
        try
        {
            if (!("userid" in params) || !("attacker" in params)) return;
            local victim = GetPlayerFromUserID(params.userid);
            local attacker = GetPlayerFromUserID(params.attacker);
            if (victim == null || attacker == null || victim == attacker) return;
            if (!victim.IsValid() || !attacker.IsValid()) return;
            if (victim.IsSurvivor()) return;
            if (!this.IsCrestWeapon(attacker)) return;

            local wepName = ("weapon" in params && params.weapon != null) ? params.weapon.tolower() : "";
            local dmgType = ("type" in params) ? params.type : 0;
            if ((dmgType & 8) != 0 || (dmgType & 64) != 0 || (dmgType & 2) != 0) return;
            if (wepName != "melee" && wepName != "qfnu_crest" && wepName != "weapon_melee" && wepName != "") return;

            local isTank = false;
            try { isTank = (victim.GetZombieType() == 8); } catch (e) {}
            local dir = this.CalcDir(attacker, victim);
            local vel = isTank
                ? (dir * this.TANK_HORIZ + Vector(0, 0, this.TANK_UP))
                : (dir * this.SI_HORIZ + Vector(0, 0, this.SI_UP));

            this.ApplyPlayerLaunch(victim, vel);
            this.LaunchShockwave(attacker, victim);

            if (isTank)
            {
                try { EmitSoundOn("Pan.ImpactWorld", attacker); } catch (e) {}
            }
            printl("[CBCREST_KB] player_hurt target=" + (isTank ? "TANK" : "SI") +
                   " wep=" + wepName + " type=" + dmgType +
                   " hp=" + victim.GetHealth() + " vel=" + format("%.0f", vel.Length()));
        }
        catch (e)
        {
            printl("[CBCREST_KB] player_hurt err: " + e);
        }
    },

    OnGameEvent_infected_hurt = function(params)
    {
        if (this.seq != ::CBCrestKB_Seq) return;
        try
        {
            if (!("entityid" in params) || !("attacker" in params)) return;
            local attacker = GetPlayerFromUserID(params.attacker);
            if (!this.IsCrestWeapon(attacker)) return;

            local dmgType = ("type" in params) ? params.type : 0;
            local amount = ("amount" in params) ? params.amount : 0;
            if ((dmgType & 8) != 0 || (dmgType & 64) != 0 || (dmgType & 2) != 0) return;
            if (amount < 10) return;

            local victim = EntIndexToHScript(params.entityid);
            if (victim != null && victim.IsValid() && victim.GetHealth() > 0)
            {
                local cls = victim.GetClassname();
                local dir = this.CalcDir(attacker, victim);
                local vel = dir * this.INF_HORIZ + Vector(0, 0, this.INF_UP);
                this.QueueBallistic(victim, vel, attacker);
                printl("[CBCREST_KB] infected_hurt cls=" + cls + " amt=" + amount + " type=" + dmgType);
            }
            this.LaunchShockwave(attacker, victim);
        }
        catch (e)
        {
            printl("[CBCREST_KB] infected_hurt err: " + e);
        }
    }
};

function CBCrestKB_Think()
{
    if ("CBCrestKB" in getroottable())
        return ::CBCrestKB.Think();
    return null;
}

if (self != null && self.IsValid())
{
    AddThinkToEnt(self, "CBCrestKB_Think");
}

::CBCrestKB.EnsureRegistered();
printl("[CBCREST_KB] QFNU Crest Knockback 100 initialized (seq=" + ::CBCrestKB.seq + ", ballistic+self-healing)");
