import QtQuick
import QtQuick.Layouts
import Quickshell

PanelWindow {
    id: dock

    required property Theme theme

    readonly property var appItems: [
        {
            id: "browser",
            label: "Browser",
            monogram: "Br",
            accent: "#2b6ce6",
            icon: "/usr/share/icons/Papirus/48x48/apps/google-chrome.svg",
            cmd: ["/usr/local/bin/kompyutah-ensure-browser"]
        },
        {
            id: "terminal",
            label: "Terminal",
            monogram: ">_",
            accent: "#161b22",
            icon: "/usr/share/icons/Papirus/48x48/apps/Alacritty.svg",
            cmd: ["alacritty"]
        },
        {
            id: "files",
            label: "Files",
            monogram: "Fi",
            accent: "#4b9cd3",
            icon: "/usr/share/icons/Papirus/48x48/apps/system-file-manager.svg",
            cmd: ["bash", "-lc", "pcmanfm \"$HOME/workspace\""]
        },
        {
            id: "notes",
            label: "Notes",
            monogram: "No",
            accent: "#d92b2b",
            icon: "/usr/share/icons/Papirus/48x48/apps/mousepad.svg",
            cmd: ["bash", "-lc", "mkdir -p \"$HOME/notes\" && exec mousepad \"$HOME/notes/notes.md\""]
        },
        {
            id: "writer",
            label: "Writer",
            monogram: "Wr",
            accent: "#2442d8",
            icon: "/usr/share/icons/Papirus/48x48/apps/libreoffice-writer.svg",
            cmd: ["libreoffice", "--writer"]
        },
        {
            id: "calc",
            label: "Calc",
            monogram: "Ca",
            accent: "#1f8a4c",
            icon: "/usr/share/icons/Papirus/48x48/apps/libreoffice-calc.svg",
            cmd: ["libreoffice", "--calc"]
        },
        {
            id: "pdf",
            label: "PDF",
            monogram: "PDF",
            accent: "#d92b2b",
            icon: "/usr/share/icons/Papirus/48x48/apps/evince.svg",
            cmd: ["evince"]
        }
    ]

    anchors {
        bottom: true
    }

    margins {
        bottom: 10
    }

    exclusiveZone: 0
    implicitWidth: Math.max(dockFrame.implicitWidth + 48, 480)
    implicitHeight: dockFrame.implicitHeight + 36
    color: "transparent"
    mask: Region {
        item: dockFrame
    }

    Rectangle {
        id: dockFrame
        anchors.bottom: parent.bottom
        anchors.horizontalCenter: parent.horizontalCenter
        implicitWidth: dockRow.implicitWidth + 20
        implicitHeight: 56
        radius: 16
        color: Qt.rgba(theme.bgSurface.r, theme.bgSurface.g, theme.bgSurface.b, 0.92)
        border.color: theme.borderSubtle
        border.width: 1

        RowLayout {
            id: dockRow
            anchors.centerIn: parent
            spacing: 8

            Repeater {
                model: dock.appItems

                delegate: Item {
                    id: appItem
                    required property var modelData
                    implicitWidth: 40
                    implicitHeight: 40

                    Rectangle {
                        id: tooltip
                        visible: appMouse.containsMouse
                        anchors.bottom: iconWrap.top
                        anchors.bottomMargin: 10
                        anchors.horizontalCenter: parent.horizontalCenter
                        implicitWidth: tooltipText.implicitWidth + 16
                        implicitHeight: 24
                        radius: 6
                        color: theme.bgChrome
                        border.color: theme.borderSubtle
                        border.width: 1

                        Text {
                            id: tooltipText
                            anchors.centerIn: parent
                            text: appItem.modelData.label
                            color: theme.fgInk
                            font.family: theme.fontSans
                            font.pixelSize: 11
                            font.weight: Font.Medium
                        }
                    }

                    Item {
                        id: iconWrap
                        width: 38
                        height: 38
                        anchors.centerIn: parent
                        transformOrigin: Item.Bottom
                        scale: appMouse.containsMouse ? 1.18 : 1.0

                        Behavior on scale {
                            NumberAnimation {
                                duration: 130
                                easing.type: Easing.OutCubic
                            }
                        }

                        Image {
                            id: appIcon
                            anchors.fill: parent
                            anchors.margins: 3
                            source: "file://" + appItem.modelData.icon
                            sourceSize.width: 48
                            sourceSize.height: 48
                            fillMode: Image.PreserveAspectFit
                            asynchronous: true
                            smooth: true
                            visible: status === Image.Ready
                        }

                        Rectangle {
                            anchors.fill: parent
                            anchors.margins: 3
                            radius: 9
                            visible: appIcon.status !== Image.Ready
                            color: Qt.rgba(theme.bgChrome.r, theme.bgChrome.g, theme.bgChrome.b, 0.95)
                            border.color: appItem.modelData.id === "terminal"
                                ? theme.fgInk
                                : (appItem.modelData.id === "browser" ? theme.accentCobalt : appItem.modelData.accent)
                            border.width: 1.5

                            Text {
                                anchors.centerIn: parent
                                text: appItem.modelData.monogram
                                color: appItem.modelData.id === "terminal"
                                    ? theme.fgInk
                                    : (appItem.modelData.id === "browser" ? theme.accentCobalt : appItem.modelData.accent)
                                font.family: theme.fontMono
                                font.pixelSize: appItem.modelData.monogram.length > 2 ? 10 : 12
                                font.weight: Font.Bold
                            }
                        }
                    }

                    MouseArea {
                        id: appMouse
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: Quickshell.execDetached(appItem.modelData.cmd)
                    }
                }
            }

            Rectangle {
                Layout.alignment: Qt.AlignVCenter
                width: 1
                height: 28
                color: theme.borderSubtle
                opacity: 0.85
            }

            Item {
                id: themeItem
                implicitWidth: 40
                implicitHeight: 40

                Rectangle {
                    visible: themeMouse.containsMouse
                    anchors.bottom: themeIconWrap.top
                    anchors.bottomMargin: 10
                    anchors.horizontalCenter: parent.horizontalCenter
                    implicitWidth: themeTooltipText.implicitWidth + 16
                    implicitHeight: 24
                    radius: 6
                    color: theme.bgChrome
                    border.color: theme.borderSubtle
                    border.width: 1

                    Text {
                        id: themeTooltipText
                        anchors.centerIn: parent
                        text: theme.isInk ? "Switch to Paper" : "Switch to Ink"
                        color: theme.fgInk
                        font.family: theme.fontSans
                        font.pixelSize: 11
                        font.weight: Font.Medium
                    }
                }

                Item {
                    id: themeIconWrap
                    width: 38
                    height: 38
                    anchors.centerIn: parent
                    transformOrigin: Item.Bottom
                    scale: themeMouse.containsMouse ? 1.18 : 1.0

                    Behavior on scale {
                        NumberAnimation {
                            duration: 130
                            easing.type: Easing.OutCubic
                        }
                    }

                    Image {
                        id: themeIcon
                        anchors.fill: parent
                        anchors.margins: 3
                        source: theme.isInk
                            ? "file:///usr/share/icons/Papirus/48x48/status/weather-clear.svg"
                            : "file:///usr/share/icons/Papirus/48x48/status/weather-clear-night.svg"
                        sourceSize.width: 48
                        sourceSize.height: 48
                        fillMode: Image.PreserveAspectFit
                        asynchronous: true
                        smooth: true
                        visible: status === Image.Ready
                    }

                    Canvas {
                        id: themeIconFallback
                        anchors.centerIn: parent
                        width: 22
                        height: 22
                        visible: themeIcon.status !== Image.Ready

                        property bool isInk: theme.isInk
                        property color iconColor: theme.accentPen

                        onIsInkChanged: requestPaint()
                        onIconColorChanged: requestPaint()

                        onPaint: {
                            const ctx = getContext("2d");
                            ctx.reset();
                            ctx.strokeStyle = iconColor;
                            ctx.lineWidth = 1.8;
                            ctx.lineCap = "round";
                            ctx.lineJoin = "round";

                            if (isInk) {
                                // Sun icon (switch back to Paper)
                                ctx.beginPath();
                                ctx.arc(11, 11, 4.4, 0, Math.PI * 2);
                                ctx.stroke();

                                const rays = [
                                    [11, 2.2, 11, 4.1], [11, 17.9, 11, 19.8],
                                    [2.2, 11, 4.1, 11], [17.9, 11, 19.8, 11],
                                    [4.7, 4.7, 6.1, 6.1], [15.9, 15.9, 17.3, 17.3],
                                    [17.3, 4.7, 15.9, 6.1], [6.1, 15.9, 4.7, 17.3]
                                ];
                                for (let i = 0; i < rays.length; i++) {
                                    ctx.beginPath();
                                    ctx.moveTo(rays[i][0], rays[i][1]);
                                    ctx.lineTo(rays[i][2], rays[i][3]);
                                    ctx.stroke();
                                }
                            } else {
                                // Moon icon (switch to Ink)
                                ctx.beginPath();
                                ctx.arc(11.9, 11.3, 7.2, 0.35 * Math.PI, 1.78 * Math.PI, false);
                                ctx.quadraticCurveTo(9.7, 10.7, 15.1, 17.3);
                                ctx.closePath();
                                ctx.stroke();
                            }
                        }
                    }
                }

                MouseArea {
                    id: themeMouse
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: theme.toggle()
                }
            }
        }
    }
}
