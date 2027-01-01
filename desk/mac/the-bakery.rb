# A draft: nothing is published. At a release the version and both checksums (build.sh prints them) are filled in, and the file goes into a tap as Casks/the-bakery.rb.
# It needs the signed and notarised image: Homebrew marks what it loads as downloaded, so macOS stops an unsigned app here too, and Homebrew's own list takes no app that fails Gatekeeper (Acceptable Casks).
cask "the-bakery" do
  arch arm: "arm64", intel: "x64"

  version "0.1.0"
  sha256 arm:   "0000000000000000000000000000000000000000000000000000000000000000",
         intel: "0000000000000000000000000000000000000000000000000000000000000000"

  url "https://github.com/thecandylane/thebakery/releases/download/#{version}/The-Bakery-#{version}-#{arch}.dmg"
  name "The Bakery"
  desc "Desk for the coding agents that run on your computer"
  homepage "https://bakery.lookit.space"

  livecheck do
    skip "Not released yet"
  end

  depends_on macos: :ventura

  app "The Bakery.app"

  uninstall quit:   "space.lookit.bakery",
            script: {
              executable:   "#{appdir}/The Bakery.app/Contents/Resources/node/bin/node",
              args:         ["#{appdir}/The Bakery.app/Contents/Resources/app/desk/mac/remove.mjs", "--stop"],
              must_succeed: false,
            }

  zap trash: [
    "~/Library/Application Support/The Bakery",
    "~/Library/Caches/space.lookit.bakery",
    "~/Library/HTTPStorages/space.lookit.bakery",
    "~/Library/Preferences/space.lookit.bakery.plist",
    "~/Library/Saved Application State/space.lookit.bakery.savedState",
    "~/Library/WebKit/space.lookit.bakery",
  ]
end
