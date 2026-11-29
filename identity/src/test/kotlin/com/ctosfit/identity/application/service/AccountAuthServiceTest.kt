package com.ctosfit.identity.application.service

import com.ctosfit.identity.application.port.out.AccountInviteRepository
import com.ctosfit.identity.application.port.out.CurrentUser
import com.ctosfit.identity.application.port.out.GeneratedInviteToken
import com.ctosfit.identity.application.port.out.PasswordHasher
import com.ctosfit.identity.application.port.out.UserAccountRepository
import com.ctosfit.identity.domain.AccountInvite
import com.ctosfit.identity.domain.AuthenticatedUser
import com.ctosfit.identity.domain.DuplicateAccountException
import com.ctosfit.identity.domain.AuthenticationUnavailableException
import com.ctosfit.identity.domain.InvalidCredentialsException
import com.ctosfit.identity.domain.InviteForbiddenException
import com.ctosfit.identity.domain.InviteNotValidException
import com.ctosfit.identity.domain.IssuedAccessToken
import com.ctosfit.identity.domain.RejectedInputException
import com.ctosfit.identity.domain.Role
import com.ctosfit.identity.domain.UserAccount
import com.ctosfit.identity.domain.UserId
import java.time.Clock
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class AccountAuthServiceTest {
    private val clock = Clock.fixed(Instant.parse("2026-11-28T12:00:00Z"), ZoneOffset.UTC)
    private val users = FakeUsers()
    private val invites = FakeInvites(users)
    private val passwords = FakeHasher()
    private var issued = 0
    private val tokens = com.ctosfit.identity.application.port.out.TokenIssuer { user ->
        issued += 1
        IssuedAccessToken("token-$issued-${user.roles.single()}", clock.instant().plusSeconds(900), 900)
    }

    @Test
    fun `login returns a token and hides unknown accounts`() {
        users.insert(account("owner@box.test", Role.BOX_OWNER, "secret-password"))
        val login = LoginService(LocalDatabaseAuthProvider(users, passwords), tokens)

        val issuedToken = login.login("Owner@box.test", "secret-password")

        assertEquals("token-1-BOX_OWNER", issuedToken.token)
        val failure = assertFailsWith<InvalidCredentialsException> { login.login("missing@box.test", "secret-password") }
        assertEquals("Invalid email or password.", failure.message)
        assertTrue("secret-password" !in failure.message!!)
    }

    @Test
    fun `repeated failures stop password checks for a short time`() {
        var checks = 0
        val provider = ThrottledAuthenticationProvider(
            delegate = com.ctosfit.identity.application.port.out.AuthenticationProvider {
                checks += 1
                throw InvalidCredentialsException()
            },
            clock = clock,
            maxFailures = 5,
            lockout = Duration.ofSeconds(30),
        )
        val credentials = com.ctosfit.identity.domain.LoginCredentials(
            com.ctosfit.identity.domain.EmailAddress.parse("owner@box.test"),
            "wrong-password",
        )
        repeat(6) { assertFailsWith<InvalidCredentialsException> { provider.authenticate(credentials) } }
        assertEquals(5, checks)
    }

    @Test
    fun `oidc provider refuses password login`() {
        assertFailsWith<AuthenticationUnavailableException> {
            OidcAuthenticationProvider().authenticate(
                com.ctosfit.identity.domain.LoginCredentials(
                    com.ctosfit.identity.domain.EmailAddress.parse("owner@box.test"),
                    "secret-password",
                ),
            )
        }
    }

    @Test
    fun `invite permissions follow the caller role`() {
        val owner = user("owner", Role.BOX_OWNER)
        val coach = user("coach", Role.COACH)
        val athlete = user("athlete", Role.ATHLETE)
        assertTrue(ManageAccountInvitesService.canInvite(owner.roles, Role.COACH))
        assertTrue(ManageAccountInvitesService.canInvite(coach.roles, Role.ATHLETE))
        assertFailsWith<InviteForbiddenException> { invitesFor(coach).create("coach2@box.test", Role.COACH) }
        assertFailsWith<InviteForbiddenException> { invitesFor(athlete).create("athlete2@box.test", Role.ATHLETE) }

        val created = invitesFor(owner).create("new-coach@box.test", Role.COACH)
        assertEquals("http://ctosfit.test/invite/raw-token", created.inviteLink)
        assertEquals(Role.COACH, invitesFor(owner).preview("raw-token").role)
        assertEquals(listOf(created.id), invitesFor(owner).listPending().map { it.id })
        assertEquals(emptyList(), invitesFor(coach).listPending())
        assertFailsWith<InviteForbiddenException> { invitesFor(owner).create("new-coach@box.test", Role.ATHLETE) }
        assertFailsWith<InviteForbiddenException> { invitesFor(coach).revoke(created.id) }
        invitesFor(owner).revoke(created.id)
        assertFailsWith<InviteNotValidException> { invitesFor(owner).preview("raw-token") }
    }

    @Test
    fun `expired and used invites cannot be accepted`() {
        val owner = user("owner", Role.BOX_OWNER)
        val service = invitesFor(owner)
        service.create("athlete@box.test", Role.ATHLETE)
        val accept = acceptService()
        clockForward(Duration.ofDays(8))
        assertFailsWith<InviteNotValidException> { accept.accept("raw-token", "Ada Athlete", "long-password") }

        clockForward(Duration.ofDays(-8))
        val token = accept.accept("raw-token", "Ada Athlete", "long-password")
        assertEquals(Role.ATHLETE, users.findByEmail("athlete@box.test")!!.roles.single())
        assertTrue(token.token.contains("ATHLETE"))
        assertFailsWith<InviteNotValidException> { accept.accept("raw-token", "Ada Athlete", "long-password") }
    }

    @Test
    fun `bootstrap creates the first owner only when the table is empty`() {
        val bootstrap = BootstrapAdminService(users, passwords, clock)
        bootstrap.ensure("", "")
        assertEquals(0, users.count())
        bootstrap.ensure("admin@box.test", "bootstrap-password")
        assertEquals(Role.BOX_OWNER, users.findByEmail("admin@box.test")!!.roles.single())
        bootstrap.ensure("other@box.test", "bootstrap-password")
        assertEquals(1, users.count())
        assertFailsWith<RejectedInputException> { BootstrapAdminService(FakeUsers(), passwords, clock).ensure("short@box.test", "short") }
        BootstrapAdminService(RacingUsers(), passwords, clock).ensure("admin@box.test", "bootstrap-password")
    }

    private fun invitesFor(caller: AuthenticatedUser) = ManageAccountInvitesService(
        invites = invites,
        users = users,
        currentUser = CurrentUser { caller },
        tokens = { GeneratedInviteToken("raw-token", AcceptAccountInviteService.hash("raw-token")) },
        links = { raw -> "http://ctosfit.test/invite/$raw" },
        clock = mutableClock,
    )

    private fun acceptService() = AcceptAccountInviteService(invites, users, passwords, tokens, mutableClock)

    private val start = Instant.parse("2026-11-28T12:00:00Z")
    private var now = start
    private val mutableClock = object : Clock() {
        override fun getZone() = ZoneOffset.UTC
        override fun withZone(zone: java.time.ZoneId) = this
        override fun instant() = now
    }

    private fun clockForward(duration: Duration) {
        now = now.plus(duration)
    }

    private fun user(id: String, role: Role) = AuthenticatedUser(UserId(id), "$id@box.test", id, setOf(role))

    private fun account(email: String, role: Role, password: String) = UserAccount(
        id = UserId(email),
        email = email,
        displayName = email,
        passwordHash = passwords.hash(password),
        roles = setOf(role),
        createdAt = start,
    )
}

private class FakeHasher : PasswordHasher {
    override fun hash(password: String) = "hash:$password"
    override fun matches(password: String, passwordHash: String) = passwordHash == "hash:$password"
}

private class RacingUsers : UserAccountRepository {
    override fun count() = 0L
    override fun findByEmail(email: String): UserAccount? = null
    override fun findById(id: UserId): UserAccount? = null
    override fun insert(account: UserAccount) = throw DuplicateAccountException()
}

private class FakeUsers : UserAccountRepository {
    private val accounts = mutableListOf<UserAccount>()
    override fun count() = accounts.size.toLong()
    override fun findByEmail(email: String) = accounts.firstOrNull { it.email == email }
    override fun findById(id: UserId) = accounts.firstOrNull { it.id == id }
    override fun insert(account: UserAccount) {
        accounts += account
    }
}

private class FakeInvites(private val users: FakeUsers) : AccountInviteRepository {
    private val invites = mutableListOf<AccountInvite>()
    override fun insert(invite: AccountInvite) {
        invites += invite
    }
    override fun findByTokenHash(tokenHash: String) = invites.firstOrNull { it.tokenHash == tokenHash }
    override fun findPending(now: Instant) = invites.filter { it.acceptedAt == null && it.expiresAt.isAfter(now) }
    override fun hasPendingEmail(email: String, now: Instant) = findPending(now).any { it.email == email }
    override fun deletePending(id: String): Boolean {
        val index = invites.indexOfFirst { it.id == id && it.acceptedAt == null }
        if (index < 0) return false
        invites.removeAt(index)
        return true
    }
    override fun accept(inviteId: String, account: UserAccount, acceptedAt: Instant): Boolean {
        val index = invites.indexOfFirst { it.id == inviteId && it.acceptedAt == null && it.expiresAt.isAfter(acceptedAt) }
        if (index < 0) return false
        users.insert(account)
        val current = invites[index]
        invites[index] = current.copy(acceptedAt = acceptedAt)
        return true
    }
}
