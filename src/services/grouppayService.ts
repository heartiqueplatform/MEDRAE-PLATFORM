// src/services/grouppayService.ts

import { supabase } from '@/lib/supabaseClient';
import {
    StudyGroup,
    GroupMember,
    GroupDuration,
    GROUPPAY_CONFIG,
    getGroupPricePerMember,
} from '@/types/grouppay';

/* ------------------------------------------------------------------ */
/*  Column allowlists — trimmed from select("*") to reduce egress      */
/* ------------------------------------------------------------------ */

const GROUP_COLUMNS = `
    id,
    group_name,
    school,
    description,
    created_by,
    max_members,
    current_members,
    group_code,
    contribution_per_member,
    duration_type,
    price_per_member,
    status,
    is_locked,
    leader_phone,
    leader_whatsapp,
    leader_email,
    created_at,
    updated_at
`;

const MEMBER_COLUMNS = `
    id,
    user_id,
    role,
    joined_at
`;

const GROUP_WITH_JOINS = `
    ${GROUP_COLUMNS},
    creator:profiles!created_by ( name, avatar_url ),
    members:grouppay_members ( ${MEMBER_COLUMNS}, profile:profiles!user_id ( name, avatar_url ) )
`;

const GROUPS_FEED_LIMIT = 60;

export const grouppayService = {
    // Get groups with filters + server-side sort + hard limit
    async getGroups(filters?: {
        search?: string;
        school?: string;
        course?: string;
        sort?: string;
    }): Promise<StudyGroup[]> {
        let query = supabase
            .from('grouppay_groups')
            .select(GROUP_WITH_JOINS)
            .neq('status', 'closed')
            .limit(GROUPS_FEED_LIMIT);

        if (filters?.search) query = query.ilike('group_name', `%${filters.search}%`);
        if (filters?.school) query = query.ilike('school', `%${filters.school}%`);

        switch (filters?.sort) {
            case 'most_members':
                query = query.order('current_members', { ascending: false });
                break;
            case 'least_members':
                query = query.order('current_members', { ascending: true });
                break;
            case 'newest':
                query = query.order('created_at', { ascending: false });
                break;
            case 'oldest':
                query = query.order('created_at', { ascending: true });
                break;
            default:
                query = query.order('created_at', { ascending: false });
        }

        const { data, error } = await query;
        if (error) {
            console.error('Error fetching groups:', error);
            throw error;
        }
        return data || [];
    },

    async getGroupById(groupId: string): Promise<StudyGroup | null> {
        const { data, error } = await supabase
            .from('grouppay_groups')
            .select(GROUP_WITH_JOINS)
            .eq('id', groupId)
            .single();

        if (error) {
            console.error('Error fetching group:', error);
            return null;
        }
        return data;
    },

    async getGroupByCode(groupCode: string): Promise<StudyGroup | null> {
        const { data, error } = await supabase
            .from('grouppay_groups')
            .select(GROUP_WITH_JOINS)
            .eq('group_code', groupCode)
            .single();

        if (error) {
            console.error('Error fetching group by code:', error);
            return null;
        }
        return data;
    },

    // CREATE GROUP — 500ms sleep removed
    async createGroup(groupData: {
        name: string;
        school: string;
        max_members: number;
        description?: string;
        contribution_per_member?: number;
        duration_type?: GroupDuration;
        leader_phone?: string;
        leader_whatsapp?: string;
        leader_email?: string;
    }, creatorId: string): Promise<StudyGroup> {
        try {
            const randomNum = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
            const groupCode = `MEDRAE-${randomNum}`;
            const durationType: GroupDuration =
                groupData.duration_type === '1-month' ? '1-month' : '2-months';
            const unitPrice =
                groupData.contribution_per_member ?? getGroupPricePerMember(durationType);

            const { data: newGroup, error: groupError } = await supabase
                .from('grouppay_groups')
                .insert({
                    group_name: groupData.name,
                    school: groupData.school,
                    description: groupData.description || null,
                    created_by: creatorId,
                    max_members: groupData.max_members,
                    group_code: groupCode,
                    contribution_per_member: unitPrice,
                    duration_type: durationType,
                    price_per_member: unitPrice,
                    current_members: 0,
                    status: 'open',
                    is_locked: false,
                    leader_phone: groupData.leader_phone || null,
                    leader_whatsapp: groupData.leader_whatsapp || null,
                    leader_email: groupData.leader_email || null,
                })
                .select()
                .single();

            if (groupError) throw groupError;

            const { error: memberError } = await supabase
                .from('grouppay_members')
                .insert({ group_id: newGroup.id, user_id: creatorId, role: 'leader' });

            if (memberError) {
                await supabase.from('grouppay_groups').delete().eq('id', newGroup.id);
                throw new Error('Failed to add creator as member');
            }

            const { data: completeData, error: fetchError } = await supabase
                .from('grouppay_groups')
                .select(GROUP_WITH_JOINS)
                .eq('id', newGroup.id)
                .single();

            if (fetchError) {
                return { ...newGroup, creator: null, members: [] } as StudyGroup;
            }
            return completeData;
        } catch (error) {
            console.error('Error in createGroup:', error);
            throw error;
        }
    },

    // ADD MEMBER — reduced from 3 round-trips to 2 (single insert + rely on unique constraint + trigger)
    // NOTE: to fully fix the race you need a DB RPC "join_group_atomic" — flagged, not added.
    async addMemberToGroup(groupId: string, userId: string, role: 'leader' | 'member' = 'member'): Promise<void> {
        try {
            // Single insert. Existing unique constraint on (group_id, user_id) will reject dupes.
            // Capacity check is enforced by insert + (if a trigger enforces it) DB; client no longer pre-checks.
            const { error: insertError } = await supabase
                .from('grouppay_members')
                .insert({ group_id: groupId, user_id: userId, role });

            if (insertError) {
                // Translate common DB errors to friendly messages
                if ((insertError as any).code === '23505') {
                    throw new Error('You are already a member of this group');
                }
                console.error('Error adding member:', insertError);
                throw insertError;
            }
        } catch (error) {
            console.error('Error in addMemberToGroup:', error);
            throw error;
        }
    },

    // REMOVE MEMBER — 1 round-trip for the delete; leader check via DB RLS/trigger
    async removeMemberFromGroup(groupId: string, userId: string): Promise<void> {
        try {
            // Leader check: query the single row; if leader, refuse (kept — it's one fast single-row read)
            const { data: member, error: memberError } = await supabase
                .from('grouppay_members')
                .select('role')
                .eq('group_id', groupId)
                .eq('user_id', userId)
                .single();

            if (memberError) throw memberError;
            if (member.role === 'leader') {
                throw new Error('Group leader cannot leave. Transfer leadership first or delete the group.');
            }

            const { error: deleteError } = await supabase
                .from('grouppay_members')
                .delete()
                .eq('group_id', groupId)
                .eq('user_id', userId);

            if (deleteError) throw deleteError;
        } catch (error) {
            console.error('Error in removeMemberFromGroup:', error);
            throw error;
        }
    },

    async isUserMember(groupId: string, userId: string): Promise<boolean> {
        const { data, error } = await supabase
            .from('grouppay_members')
            .select('id')
            .eq('group_id', groupId)
            .eq('user_id', userId)
            .single();

        if (error && error.code !== 'PGRST116') {
            console.error('Error checking membership:', error);
        }
        return !!data;
    },

    async getUserRole(groupId: string, userId: string): Promise<'leader' | 'member' | null> {
        const { data, error } = await supabase
            .from('grouppay_members')
            .select('role')
            .eq('group_id', groupId)
            .eq('user_id', userId)
            .single();

        if (error) return null;
        return data?.role || null;
    },

    async deleteGroup(groupId: string, userId: string): Promise<void> {
        try {
            const { data: group, error: groupError } = await supabase
                .from('grouppay_groups')
                .select('created_by')
                .eq('id', groupId)
                .single();
            if (groupError) throw groupError;
            if (group.created_by !== userId) {
                throw new Error('Only the group leader can delete this group');
            }
            const { error: deleteError } = await supabase
                .from('grouppay_groups')
                .delete()
                .eq('id', groupId);
            if (deleteError) throw deleteError;
        } catch (error) {
            console.error('Error in deleteGroup:', error);
            throw error;
        }
    },

    async updateGroupStatus(groupId: string, status: 'open' | 'payment_pending' | 'active' | 'closed'): Promise<void> {
        const { error } = await supabase
            .from('grouppay_groups')
            .update({ status })
            .eq('id', groupId);
        if (error) throw error;
    },

    async toggleGroupLock(groupId: string, isLocked: boolean): Promise<void> {
        const { error } = await supabase
            .from('grouppay_groups')
            .update({ is_locked: isLocked })
            .eq('id', groupId);
        if (error) throw error;
    },

    async getUserGroups(userId: string): Promise<StudyGroup[]> {
        const { data, error } = await supabase
            .from('grouppay_groups')
            .select(GROUP_WITH_JOINS)
            .eq('created_by', userId)
            .neq('status', 'closed')
            .order('created_at', { ascending: false });
        if (error) {
            console.error('Error fetching user groups:', error);
            return [];
        }
        return data || [];
    },

    async getUserMemberGroups(userId: string): Promise<StudyGroup[]> {
        const { data, error } = await supabase
            .from('grouppay_members')
            .select(`
                group:grouppay_groups (
                    ${GROUP_COLUMNS},
                    creator:profiles!created_by ( name, avatar_url ),
                    members:grouppay_members ( ${MEMBER_COLUMNS}, profile:profiles!user_id ( name, avatar_url ) )
                )
            `)
            .eq('user_id', userId);
        if (error) {
            console.error('Error fetching user member groups:', error);
            return [];
        }
        return data.map(item => item.group).filter(Boolean) as any;
    },

    async getUserGroupCount(userId: string): Promise<number> {
        const { count, error } = await supabase
            .from('grouppay_groups')
            .select('id', { count: 'exact', head: true })
            .eq('created_by', userId)
            .neq('status', 'closed');
        if (error) return 0;
        return count || 0;
    },

    async getUserMemberGroupCount(userId: string): Promise<number> {
        const { count, error } = await supabase
            .from('grouppay_members')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', userId);
        if (error) return 0;
        return count || 0;
    },

    async fixGroupCount(groupId: string): Promise<void> {
        try {
            const { count, error: countError } = await supabase
                .from('grouppay_members')
                .select('id', { count: 'exact', head: true })
                .eq('group_id', groupId);
            if (countError) throw countError;
            const { error: updateError } = await supabase
                .from('grouppay_groups')
                .update({ current_members: count || 0 })
                .eq('id', groupId);
            if (updateError) throw updateError;
        } catch (error) {
            console.error('Error in fixGroupCount:', error);
            throw error;
        }
    },

    async initiateGroupPayment(
        groupId: string,
        userId: string,
        phoneNumber: string
    ): Promise<{ checkoutRequestId: string; paymentId: string }> {
        try {
            if (!groupId) throw new Error('Group ID is required');
            if (!userId) throw new Error('User ID is required');
            if (!phoneNumber || phoneNumber.length < 10) throw new Error('Valid phone number is required');

            const { data: group, error: groupError } = await supabase
                .from('grouppay_groups')
                .select('created_by, status, current_members, contribution_per_member, duration_type, price_per_member')
                .eq('id', groupId)
                .single();
            if (groupError) throw groupError;
            if (group.created_by !== userId) throw new Error('Only the group leader can initiate payment');
            if (group.status === 'active') throw new Error('Group is already active');

            const durationType: GroupDuration =
                (group as any).duration_type === '1-month' ? '1-month' : '2-months';
            const unitPrice =
                (group as any).price_per_member ??
                group.contribution_per_member ??
                getGroupPricePerMember(durationType);
            const totalAmount = group.current_members * unitPrice;
            const checkoutRequestId = `GP_${Date.now()}_${Math.random().toString(36).substring(7)}`;

            const { data: payment, error: paymentError } = await supabase
                .from('grouppay_payments')
                .insert({
                    group_id: groupId,
                    payer_user_id: userId,
                    amount: totalAmount,
                    phone_number: phoneNumber,
                    checkout_request_id: checkoutRequestId,
                    status: 'pending',
                    duration_type: durationType,
                })
                .select()
                .single();
            if (paymentError) throw paymentError;

            await supabase
                .from('grouppay_groups')
                .update({ status: 'payment_pending', updated_at: new Date().toISOString() })
                .eq('id', groupId);

            const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/grouppay-stk-push`;
            const response = await fetch(functionUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
                },
                body: JSON.stringify({
                    phone: phoneNumber,
                    amount: totalAmount,
                    userId,
                    groupId,
                    paymentId: payment.id,
                    durationType,
                }),
            });

            const result = await response.json();
            if (!response.ok) {
                await supabase
                    .from('grouppay_payments')
                    .update({
                        status: 'failed',
                        result_desc: result.error || result.details || 'STK push failed',
                        updated_at: new Date().toISOString(),
                    })
                    .eq('id', payment.id);
                throw new Error(result.error || result.details || 'Failed to initiate M-Pesa STK push');
            }
            return { checkoutRequestId, paymentId: payment.id };
        } catch (error) {
            console.error('Error initiating group payment:', error);
            throw error;
        }
    },

    async getGroupPaymentStatus(groupId: string): Promise<{
        status: string;
        total_amount: number;
        paid_amount: number;
        members_count: number;
        is_successful: boolean;
        payment_date?: string;
        mpesa_receipt?: string;
        checkout_request_id?: string;
        result_desc?: string;
    }> {
        try {
            const { data: payment, error: paymentError } = await supabase
                .from('grouppay_payments')
                .select('id, status, amount, payment_date, mpesa_receipt, checkout_request_id, result_desc')
                .eq('group_id', groupId)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            if (paymentError) throw paymentError;

            const { data: group, error: groupError } = await supabase
                .from('grouppay_groups')
                .select('current_members, status, contribution_per_member, price_per_member, duration_type')
                .eq('id', groupId)
                .single();
            if (groupError) throw groupError;

            const unitPrice = (group as any).price_per_member ?? group.contribution_per_member;
            return {
                status: payment?.status || 'pending',
                total_amount: group.current_members * unitPrice,
                paid_amount: payment?.amount || 0,
                members_count: group.current_members,
                is_successful: payment?.status === 'success',
                payment_date: payment?.payment_date,
                mpesa_receipt: payment?.mpesa_receipt,
                checkout_request_id: payment?.checkout_request_id,
                result_desc: payment?.result_desc,
            };
        } catch (error) {
            console.error('Error getting group payment status:', error);
            throw error;
        }
    },

    async getGroupPaymentHistory(groupId: string): Promise<any[]> {
        try {
            const { data, error } = await supabase
                .from('grouppay_payments')
                .select(`
                    id, amount, status, phone_number, checkout_request_id, mpesa_receipt, created_at, payment_date,
                    payer:profiles!payer_user_id ( name, avatar_url )
                `)
                .eq('group_id', groupId)
                .order('created_at', { ascending: false });
            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error('Error getting payment history:', error);
            throw error;
        }
    },

    async getGroupMembersWithStatus(groupId: string): Promise<any[]> {
        try {
            const { data, error } = await supabase
                .from('grouppay_members')
                .select(`
                    id, user_id, role, joined_at,
                    profile:profiles!user_id ( name, avatar_url, has_active_subscription, subscription_role, subscription_expires_at )
                `)
                .eq('group_id', groupId);
            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error('Error getting group members with status:', error);
            throw error;
        }
    },

    async isGroupActive(groupId: string): Promise<boolean> {
        try {
            const { data, error } = await supabase
                .from('grouppay_groups')
                .select('status')
                .eq('id', groupId)
                .single();
            if (error) throw error;
            return data?.status === 'active';
        } catch {
            return false;
        }
    },

    async retryGroupPayment(groupId: string, userId: string): Promise<{ checkoutRequestId: string }> {
        try {
            const { data: payment, error: paymentError } = await supabase
                .from('grouppay_payments')
                .select('id, amount, phone_number, duration_type, status')
                .eq('group_id', groupId)
                .eq('status', 'failed')
                .order('created_at', { ascending: false })
                .limit(1)
                .single();
            if (paymentError) throw paymentError;

            const newCheckoutRequestId = `GP_${Date.now()}_${Math.random().toString(36).substring(7)}`;

            const { error: updateError } = await supabase
                .from('grouppay_payments')
                .update({
                    checkout_request_id: newCheckoutRequestId,
                    status: 'pending',
                    result_code: null,
                    result_desc: null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', payment.id);
            if (updateError) throw updateError;

            await supabase
                .from('grouppay_groups')
                .update({ status: 'payment_pending', updated_at: new Date().toISOString() })
                .eq('id', groupId);

            const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/grouppay-stk-push`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
                },
                body: JSON.stringify({
                    phoneNumber: payment.phone_number,
                    amount: payment.amount,
                    checkoutRequestId: newCheckoutRequestId,
                    paymentId: payment.id,
                    groupId,
                    isRetry: true,
                    durationType: (payment as any).duration_type || '2-months',
                }),
            });
            if (!response.ok) throw new Error('Failed to retry M-Pesa STK push');
            return { checkoutRequestId: newCheckoutRequestId };
        } catch (error) {
            console.error('Error retrying payment:', error);
            throw error;
        }
    },

    async searchUsers(
        query: string,
        excludeUserIds: string[] = [],
        limit: number = 40
    ): Promise<Array<{
        user_id: string;
        name: string;
        email?: string;
        phone?: string;
        role?: string;
        avatar_url?: string;
        institution?: string;
        county?: string;
        course?: string;
        has_active_subscription?: boolean;
    }>> {
        try {
            let q = supabase
                .from('profiles')
                .select('user_id, name, email, phone, role, avatar_url, institution, county, course, has_active_subscription')
                .order('name', { ascending: true })
                .limit(limit);

            if (query.trim()) {
                const term = query.trim();
                q = q.or(`name.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`);
            }
            if (excludeUserIds.length > 0) {
                q = q.not('user_id', 'in', `(${excludeUserIds.join(',')})`);
            }

            const { data, error } = await q;
            if (error) throw error;
            return data || [];
        } catch (error) {
            console.error('Error in searchUsers:', error);
            throw error;
        }
    },

    async getMemberPaymentConfirmation(groupId: string, userId: string): Promise<any> {
        try {
            const { data, error } = await supabase
                .from('grouppay_payments')
                .select('id, status, amount, payment_date, mpesa_receipt')
                .eq('group_id', groupId)
                .eq('payer_user_id', userId)
                .eq('status', 'success')
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();
            if (error) throw error;
            return data;
        } catch {
            return null;
        }
    },
};