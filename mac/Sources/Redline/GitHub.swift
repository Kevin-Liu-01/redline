import Foundation

struct PullRequest: Identifiable, Hashable, Decodable {
    struct Repo: Hashable, Decodable { let name: String; let nameWithOwner: String }
    struct Author: Hashable, Decodable { let login: String }
    let number: Int
    let title: String
    let url: String
    let isDraft: Bool
    let updatedAt: Date
    let repository: Repo
    let author: Author
    var id: String { "\(repository.nameWithOwner)#\(number)" }
    var source: Source { .pull(repository.nameWithOwner, number) }
}

enum GitHubState: Equatable { case unknown, missing, signedOut, ready }

/// Pull requests come from the GitHub CLI, so redline never holds a token of its own.
enum GitHub {
    static var exe: String? { Shell.which("gh") }

    static func state() async -> GitHubState {
        guard let gh = exe else { return .missing }
        do { _ = try await Shell.run(gh, ["auth", "status", "--hostname", "github.com"]); return .ready } catch { return .signedOut }
    }

    static func search(_ filter: String) async throws -> [PullRequest] {
        guard let gh = exe else { return [] }
        let data = try await Shell.run(gh, ["search", "prs", filter, "--state=open", "--sort=updated", "--limit=25",
                                            "--json", "number,title,url,isDraft,updatedAt,repository,author"])
        let dec = JSONDecoder()
        dec.dateDecodingStrategy = .iso8601
        return try dec.decode([PullRequest].self, from: data)
    }
}
