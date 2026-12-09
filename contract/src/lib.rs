//! A publicly callable, owner-funded CCD payment policy on Concordium.
#![cfg_attr(target_arch = "wasm32", no_std)]
use concordium_std::*;

const DAY_MS: u64 = 86_400_000;

#[derive(Serialize, SchemaType, Clone, Copy)]
pub struct Limits {
    pub per_payment: Amount,
    pub daily: Amount,
}

#[derive(Serial, DeserialWithState)]
#[concordium(state_parameter = "S")]
pub struct State<S: HasStateApi = StateApi> {
    pub owner: AccountAddress,
    pub limits: Limits,
    pub day: u64,
    pub spent: Amount,
    pub payees: StateSet<AccountAddress, S>,
}

#[derive(Serialize, SchemaType)]
pub struct Proposal {
    pub recipient: AccountAddress,
    pub amount: Amount,
    pub memo: String,
}

#[derive(Serialize, SchemaType)]
pub struct Allow {
    pub payee: AccountAddress,
    pub enabled: bool,
}

/// Reason 0 = approved; 1 = per payment; 2 = daily; 3 = payee; 4 = balance.
#[derive(Serialize, SchemaType, Debug, PartialEq, Eq)]
pub struct Decision {
    pub recipient: AccountAddress,
    pub amount: Amount,
    pub approved: bool,
    pub reason: u8,
}

#[derive(Serialize, SchemaType)]
pub struct View {
    pub owner: AccountAddress,
    pub per_payment: Amount,
    pub daily: Amount,
    pub spent_today: Amount,
    pub day: u64,
    pub balance: Amount,
}

#[derive(Serialize, Debug, PartialEq, Eq, Reject, SchemaType)]
pub enum Error {
    #[from(ParseError)]
    Parse,
    Unauthorized,
    #[from(LogError)]
    Log,
    #[from(TransferError)]
    Transfer,
}

#[init(contract = "spend_guard", parameter = "Limits", error = "Error")]
fn init(ctx: &InitContext, builder: &mut StateBuilder) -> Result<State, Error> {
    Ok(State {
        owner: ctx.init_origin(),
        limits: ctx.parameter_cursor().get()?,
        day: ctx.metadata().slot_time().timestamp_millis() / DAY_MS,
        spent: Amount::zero(),
        payees: builder.new_set(),
    })
}

#[receive(contract = "spend_guard", name = "deposit", payable)]
fn deposit(_ctx: &ReceiveContext, _host: &Host<State>, _amount: Amount) -> ReceiveResult<()> {
    Ok(())
}

fn reason(limits: Limits, spent: Amount, amount: Amount, allowed: bool, balance: Amount) -> u8 {
    if amount > limits.per_payment {
        1
    } else if spent.micro_ccd.checked_add(amount.micro_ccd).map_or(true, |n| n > limits.daily.micro_ccd) {
        2
    } else if !allowed {
        3
    } else if amount > balance {
        4
    } else {
        0
    }
}

fn spent_today(day: u64, stored_day: u64, spent: Amount) -> Amount {
    if day == stored_day { spent } else { Amount::zero() }
}

#[receive(contract = "spend_guard", name = "propose", parameter = "Proposal", return_value = "Decision", error = "Error", mutable, enable_logger)]
fn propose(ctx: &ReceiveContext, host: &mut Host<State>, logger: &mut Logger) -> Result<Decision, Error> {
    let p: Proposal = ctx.parameter_cursor().get()?;
    let day = ctx.metadata().slot_time().timestamp_millis() / DAY_MS;
    let state = host.state();
    let spent = spent_today(day, state.day, state.spent);
    let reason = reason(state.limits, spent, p.amount, state.payees.contains(&p.recipient), host.self_balance());
    let decision = Decision { recipient: p.recipient, amount: p.amount, approved: reason == 0, reason };
    if decision.approved {
        host.invoke_transfer(&p.recipient, p.amount)?;
        let state = host.state_mut();
        state.day = day;
        state.spent = spent + p.amount;
    }
    logger.log(&decision)?;
    Ok(decision)
}

fn owner(ctx: &ReceiveContext, state: &State) -> Result<(), Error> {
    ensure!(ctx.sender() == Address::Account(state.owner), Error::Unauthorized);
    Ok(())
}

#[receive(contract = "spend_guard", name = "set_limits", parameter = "Limits", error = "Error", mutable)]
fn set_limits(ctx: &ReceiveContext, host: &mut Host<State>) -> Result<(), Error> {
    owner(ctx, host.state())?;
    host.state_mut().limits = ctx.parameter_cursor().get()?;
    Ok(())
}

#[receive(contract = "spend_guard", name = "allow", parameter = "Allow", error = "Error", mutable)]
fn allow(ctx: &ReceiveContext, host: &mut Host<State>) -> Result<(), Error> {
    owner(ctx, host.state())?;
    let p: Allow = ctx.parameter_cursor().get()?;
    if p.enabled { host.state_mut().payees.insert(p.payee); }
    else { host.state_mut().payees.remove(&p.payee); }
    Ok(())
}

#[receive(contract = "spend_guard", name = "withdraw", parameter = "Amount", error = "Error", mutable)]
fn withdraw(ctx: &ReceiveContext, host: &mut Host<State>) -> Result<(), Error> {
    owner(ctx, host.state())?;
    let amount: Amount = ctx.parameter_cursor().get()?;
    host.invoke_transfer(&host.state().owner, amount)?;
    Ok(())
}

#[receive(contract = "spend_guard", name = "view", return_value = "View")]
fn view(ctx: &ReceiveContext, host: &Host<State>) -> ReceiveResult<View> {
    let s = host.state();
    let day = ctx.metadata().slot_time().timestamp_millis() / DAY_MS;
    Ok(View { owner: s.owner, per_payment: s.limits.per_payment, daily: s.limits.daily,
        spent_today: spent_today(day, s.day, s.spent), day, balance: host.self_balance() })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn a(n: u64) -> Amount { Amount::from_micro_ccd(n) }
    fn limits() -> Limits { Limits { per_payment: a(100), daily: a(200) } }

    #[test]
    fn policy_priority_and_boundaries() {
        assert_eq!(reason(limits(), a(100), a(100), true, a(100)), 0);
        assert_eq!(reason(limits(), a(200), a(101), false, a(0)), 1);
        assert_eq!(reason(limits(), a(101), a(100), false, a(0)), 2);
        assert_eq!(reason(limits(), a(0), a(100), false, a(0)), 3);
        assert_eq!(reason(limits(), a(0), a(100), true, a(99)), 4);
    }

    #[test]
    fn overflow_rejects_instead_of_wrapping() {
        let l = Limits { per_payment: a(u64::MAX), daily: a(u64::MAX) };
        assert_eq!(reason(l, a(u64::MAX), a(1), true, a(u64::MAX)), 2);
    }

    #[test]
    fn utc_day_rollover_resets_spending() {
        assert_eq!(spent_today(10, 10, a(199)), a(199));
        assert_eq!(spent_today(11, 10, a(199)), a(0));
    }
}
